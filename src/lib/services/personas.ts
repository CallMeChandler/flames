import "server-only";
import { z } from "zod";
import { canonicalPair, db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { assertStaff } from "@/lib/authorization/actor";
import { audit } from "@/lib/audit";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { ageOn } from "@/lib/eligibility/rules";
import { listMessages, sendMessage } from "./chat";
import { respondToLike, sendLike } from "./spark";
import { respondFriendRequest, sendFriendRequest } from "./circle";

/**
 * Staff test personas: synthetic DEMO profiles (created with `pnpm personas seed`) that an ADMIN
 * can act as, to test likes, matches and chat end to end against a real staff account.
 *
 * Safety rules, all enforced here and in `demoScope`:
 *  - off unless STAFF_TEST_PERSONAS=true (or DEMO_MODE);
 *  - only ADMINs may act, and only as a profile marked isDemo;
 *  - the other side must be a staff account, never a real member;
 *  - every action goes through the same services members use, and is audit-logged.
 */
export function personasEnabled() {
  const e = env();
  return e.DEMO_MODE || e.STAFF_TEST_PERSONAS;
}

async function guard(adminId: string, personaId?: string, targetId?: string) {
  if (!personasEnabled()) throw new AppError("NOT_FOUND", "Test personas are turned off");
  await assertStaff(adminId, "ADMIN");
  if (personaId) {
    const p = await db.profile.findUnique({ where: { userId: personaId } });
    if (!p?.isDemo) throw new AppError("FORBIDDEN", "You can only act as a demo test persona.");
  }
  if (targetId) {
    const [staff, profile] = await Promise.all([
      db.staffRole.findUnique({ where: { userId: targetId } }),
      db.profile.findUnique({ where: { userId: targetId }, select: { isDemo: true } }),
    ]);
    // In DEMO_MODE every account is synthetic, so a demo staff account is a fine target.
    if (!staff || (profile?.isDemo && !env().DEMO_MODE))
      throw new AppError("FORBIDDEN", "Personas can only interact with staff accounts.");
  }
}

/** The DATING or FRIEND conversation between a persona and a staff account, if any. */
async function pairConversation(a: string, b: string) {
  const [lo, hi] = canonicalPair(a, b);
  const [match, friendship] = await Promise.all([
    db.match.findUnique({
      where: { userLowId_userHighId_mode: { userLowId: lo, userHighId: hi, mode: "SPARK" } },
      include: { conversation: { select: { id: true } } },
    }),
    db.friendship.findUnique({
      where: { userLowId_userHighId: { userLowId: lo, userHighId: hi } },
      include: { conversation: { select: { id: true } } },
    }),
  ]);
  if (match?.status === "ACTIVE" && match.conversation)
    return { id: match.conversation.id, kind: "match" as const };
  if (friendship?.status === "ACTIVE" && friendship.conversation)
    return { id: friendship.conversation.id, kind: "friend" as const };
  return null;
}

/** Staff accounts a persona may interact with (the acting admin first). */
export async function personaTargets(adminId: string) {
  await guard(adminId);
  const staff = await db.staffRole.findMany({
    where: {
      user: {
        profile: {
          onboardingCompletedAt: { not: null },
          ...(env().DEMO_MODE ? {} : { isDemo: false }),
        },
      },
    },
    select: { userId: true, user: { select: { profile: { select: { displayName: true } } } } },
  });
  return staff
    .map((s) => ({
      userId: s.userId,
      displayName: s.user.profile?.displayName ?? "Staff",
      isYou: s.userId === adminId,
    }))
    .sort((a, b) => Number(b.isYou) - Number(a.isYou));
}

/** Personas with their relationship to `targetId` (a staff account). */
export async function listPersonas(adminId: string, targetId: string) {
  await guard(adminId, undefined, targetId);
  const personas = await db.profile.findMany({
    where: { isDemo: true, status: "ACTIVE" },
    orderBy: { displayName: "asc" },
    include: {
      user: {
        select: {
          photos: {
            where: { status: "APPROVED" },
            orderBy: { sortOrder: "asc" },
            take: 1,
            select: { objectKey: true },
          },
          modePreferences: { where: { enabled: true }, select: { mode: true } },
        },
      },
    },
  });
  const ids = personas.map((p) => p.userId);
  const [likes, requests] = await Promise.all([
    db.like.findMany({
      where: {
        status: "PENDING",
        OR: [
          { senderId: { in: ids }, recipientId: targetId },
          { senderId: targetId, recipientId: { in: ids } },
        ],
      },
      select: { id: true, senderId: true, recipientId: true },
    }),
    db.friendRequest.findMany({
      where: {
        status: "PENDING",
        OR: [
          { senderId: { in: ids }, recipientId: targetId },
          { senderId: targetId, recipientId: { in: ids } },
        ],
      },
      select: { id: true, senderId: true, recipientId: true },
    }),
  ]);
  const s = storage();
  const now = new Date();
  return Promise.all(
    personas.map(async (p) => {
      const key = p.user.photos[0]?.objectKey;
      const convo = await pairConversation(p.userId, targetId);
      return {
        userId: p.userId,
        displayName: p.displayName,
        age: ageOn(p.dob, now),
        gender: p.gender,
        modes: p.user.modePreferences.map((m) => m.mode),
        photoUrl: key ? await s.readUrl(key, READ_URL_TTL) : null,
        likedTarget: likes.some((l) => l.senderId === p.userId),
        likedByTarget: likes.find((l) => l.recipientId === p.userId)?.id ?? null,
        requestedTarget: requests.some((r) => r.senderId === p.userId),
        requestedByTarget: requests.find((r) => r.recipientId === p.userId)?.id ?? null,
        conversation: convo,
      };
    }),
  );
}

const actSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("like"),
    personaId: z.string(),
    targetId: z.string(),
    comment: z.string().trim().max(140).optional(),
  }),
  z.object({ action: z.literal("accept_like"), personaId: z.string(), targetId: z.string() }),
  z.object({
    action: z.literal("friend_request"),
    personaId: z.string(),
    targetId: z.string(),
    message: z.string().trim().max(200).optional(),
  }),
  z.object({ action: z.literal("accept_friend"), personaId: z.string(), targetId: z.string() }),
  z.object({
    action: z.literal("message"),
    personaId: z.string(),
    targetId: z.string(),
    body: z.string().trim().min(1).max(2000),
    clientMessageId: z.string().min(8).max(64),
  }),
]);

/** Acts as a persona through the normal member services. */
export async function personaAct(adminId: string, raw: unknown) {
  const input = actSchema.parse(raw);
  await guard(adminId, input.personaId, input.targetId);
  const { personaId, targetId } = input;
  let result: unknown;
  if (input.action === "like") {
    const photo = await db.photo.findFirst({
      where: { ownerId: targetId, status: "APPROVED" },
      orderBy: { sortOrder: "asc" },
    });
    const prompt = photo
      ? null
      : await db.promptAnswer.findFirst({
          where: { userId: targetId },
          orderBy: { sortOrder: "asc" },
        });
    if (!photo && !prompt)
      throw new AppError("VALIDATION", "That account has nothing to like yet.");
    result = await sendLike(personaId, {
      recipientId: targetId,
      ...(photo ? { targetPhotoId: photo.id } : { targetPromptAnswerId: prompt!.id }),
      comment: input.comment || undefined,
    });
  } else if (input.action === "accept_like") {
    const like = await db.like.findFirst({
      where: { senderId: targetId, recipientId: personaId, status: "PENDING" },
    });
    if (!like) throw new AppError("NOT_FOUND", "No pending like from that account.");
    result = await respondToLike(personaId, like.id, "accept");
  } else if (input.action === "friend_request") {
    result = await sendFriendRequest(personaId, {
      recipientId: targetId,
      message: input.message || undefined,
    });
  } else if (input.action === "accept_friend") {
    const req = await db.friendRequest.findFirst({
      where: { senderId: targetId, recipientId: personaId, status: "PENDING" },
    });
    if (!req) throw new AppError("NOT_FOUND", "No pending friend request from that account.");
    result = await respondFriendRequest(personaId, req.id, "accept");
  } else {
    const convo = await pairConversation(personaId, targetId);
    if (!convo) throw new AppError("CONFLICT", "Match or befriend this account first.");
    result = await sendMessage(personaId, convo.id, {
      body: input.body,
      clientMessageId: input.clientMessageId,
    });
  }
  // Message text is not copied into the audit log; the conversation itself is the record.
  await audit(db, {
    actorId: adminId,
    action: `persona.${input.action}`,
    targetType: "user",
    targetId,
    metadata: { personaId },
  });
  return result;
}

/** The persona's side of its conversation with a staff account. */
export async function personaThread(adminId: string, personaId: string, targetId: string) {
  await guard(adminId, personaId, targetId);
  const convo = await pairConversation(personaId, targetId);
  if (!convo) return { conversation: null, messages: [] };
  const page = await listMessages(personaId, convo.id);
  return { conversation: convo, messages: page.items };
}
