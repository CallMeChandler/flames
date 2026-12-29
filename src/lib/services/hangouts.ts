import "server-only";
import { z } from "zod";
import { canonicalPair, db, lockKey, serializable, type Tx } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { assertMember } from "@/lib/authorization/actor";
import { blockedIds, isBlockedEither } from "@/lib/authorization/blocks";
import { notify } from "@/lib/notifications";
import { enqueue, kickOutbox } from "@/lib/notifications/outbox";
import {
  HANGOUT_CATEGORIES,
  QUICK_LASTS_MINUTES,
  QUICK_PLANS,
  QUICK_STARTS,
} from "@/lib/validation/domain";
import { miniProfiles } from "./profile-dto";
import { moderateText } from "./spark";

export const hangoutSchema = z
  .object({
    title: z.string().trim().min(3).max(60),
    description: z.string().trim().min(10).max(500),
    category: z.enum(HANGOUT_CATEGORIES.map((c) => c.value) as [string, ...string[]]),
    hotspotId: z.string().min(1),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    capacity: z.number().int().min(2).max(50),
    joinPolicy: z.enum(["OPEN", "APPROVAL"]),
    visibility: z.enum(["MEMBERS", "FRIENDS"]),
  })
  .refine((h) => new Date(h.endsAt) > new Date(h.startsAt), {
    message: "End time must be after the start",
    path: ["endsAt"],
  })
  .refine((h) => new Date(h.startsAt).getTime() > Date.now() - 5 * 60_000, {
    message: "Start time must be in the future",
    path: ["startsAt"],
  })
  .refine((h) => new Date(h.endsAt).getTime() - new Date(h.startsAt).getTime() <= 12 * 3600_000, {
    message: "Hangouts can last up to 12 hours",
    path: ["endsAt"],
  })
  .refine((h) => new Date(h.startsAt).getTime() < Date.now() + 60 * 86400_000, {
    message: "Plan within the next 60 days",
    path: ["startsAt"],
  });

/** Derived state: FULL when accepted members (incl. host) reach capacity; COMPLETED after end. */
export function displayStatus(
  h: { status: string; endsAt: Date; capacity: number },
  accepted: number,
) {
  if (h.status === "CANCELLED") return "CANCELLED";
  if (h.status === "COMPLETED" || h.endsAt.getTime() < Date.now()) return "COMPLETED";
  if (accepted >= h.capacity) return "FULL";
  return h.status;
}

export async function createHangout(hostId: string, raw: unknown) {
  const input = hangoutSchema.parse(raw);
  await assertMember(hostId, { mode: "HANGOUTS" });
  await rateLimit(`hangout-create:${hostId}`, 10, 86400);
  const hotspot = await db.hotspot.findFirst({ where: { id: input.hotspotId, active: true } });
  if (!hotspot) throw new AppError("VALIDATION", "Choose a listed campus spot");
  return db.$transaction(async (tx) => {
    const h = await tx.hangout.create({
      data: {
        hostId,
        hotspotId: hotspot.id,
        title: moderateText(input.title),
        description: moderateText(input.description),
        category: input.category,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        capacity: input.capacity,
        joinPolicy: input.joinPolicy,
        visibility: input.visibility,
        status: "OPEN",
        members: {
          create: { userId: hostId, role: "HOST", status: "ACCEPTED", decidedAt: new Date() },
        },
      },
    });
    await tx.conversation.create({
      data: { kind: "HANGOUT", hangoutId: h.id, members: { create: { userId: hostId } } },
    });
    return { id: h.id };
  });
}

export const quickSchema = z.object({
  plan: z.enum(QUICK_PLANS.map((p) => p.value) as [string, ...string[]]),
  hotspotId: z.string().min(1),
  inMinutes: z.union(QUICK_STARTS.map((m) => z.literal(m))),
  capacity: z.number().int().min(2).max(8),
  visibility: z.enum(["MEMBERS", "FRIENDS"]),
});

/**
 * "Free now": a hangout that starts within half an hour and disappears by itself. There's no free
 * text; the server writes the notice, so it can go up without moderation. One at a time per host.
 */
export async function createQuickHangout(hostId: string, raw: unknown) {
  const input = quickSchema.parse(raw);
  await assertMember(hostId, { mode: "HANGOUTS" });
  await rateLimit(`hangout-quick:${hostId}`, 8, 86400);
  const hotspot = await db.hotspot.findFirst({ where: { id: input.hotspotId, active: true } });
  if (!hotspot) throw new AppError("VALIDATION", "Choose a listed campus spot");
  const plan = QUICK_PLANS.find((p) => p.value === input.plan)!;
  const blocked = await blockedIds(hostId);
  const out = await db.$transaction(async (tx) => {
    await lockKey(tx, `hangout-quick:${hostId}`);
    const now = Date.now();
    const live = await tx.hangout.count({
      where: { hostId, quick: true, status: "OPEN", endsAt: { gt: new Date(now) } },
    });
    if (live) throw new AppError("CONFLICT", "You already have one up. Cancel it to post another.");
    const startsAt = new Date(now + input.inMinutes * 60_000);
    const h = await tx.hangout.create({
      data: {
        hostId,
        hotspotId: hotspot.id,
        title: plan.title,
        description: `Meeting at ${hotspot.name}. Anyone is welcome to join.`,
        category: plan.category,
        startsAt,
        endsAt: new Date(startsAt.getTime() + QUICK_LASTS_MINUTES * 60_000),
        capacity: input.capacity,
        joinPolicy: "OPEN",
        visibility: input.visibility,
        quick: true,
        members: {
          create: { userId: hostId, role: "HOST", status: "ACCEPTED", decidedAt: new Date() },
        },
      },
    });
    await tx.conversation.create({
      data: { kind: "HANGOUT", hangoutId: h.id, members: { create: { userId: hostId } } },
    });
    // Friends hear about it, because nobody finds a ten-minute plan by accident.
    const rows = await tx.friendship.findMany({
      where: { status: "ACTIVE", OR: [{ userLowId: hostId }, { userHighId: hostId }] },
      select: { userLowId: true, userHighId: true },
      take: 100,
    });
    const friends = rows
      .map((f) => (f.userLowId === hostId ? f.userHighId : f.userLowId))
      .filter((id) => !blocked.has(id));
    const listening = await tx.modePreference.findMany({
      where: { userId: { in: friends }, mode: "HANGOUTS", enabled: true, paused: false },
      select: { userId: true },
    });
    for (const f of listening) await notify(tx, f.userId, "FRIEND_FREE", h.id, `hquick:${h.id}`);
    return { id: h.id };
  });
  kickOutbox();
  return out;
}

/** Visibility: MEMBERS → any eligible Hangouts user; FRIENDS → host's active friends. Blocks hide both ways. */
async function canViewHangout(
  userId: string,
  h: { hostId: string; visibility: string },
  tx: Tx | typeof db = db,
) {
  if (h.hostId === userId) return true;
  if (await isBlockedEither(userId, h.hostId, tx)) return false;
  if (h.visibility === "MEMBERS") return true;
  const [lo, hi] = canonicalPair(userId, h.hostId);
  return !!(await tx.friendship.findFirst({
    where: { userLowId: lo, userHighId: hi, status: "ACTIVE" },
  }));
}

export async function feed(
  userId: string,
  raw: { hotspotId?: string; category?: string; mine?: boolean } = {},
) {
  await assertMember(userId, { mode: "HANGOUTS" });
  const blocked = await blockedIds(userId);
  const friendRows = await db.friendship.findMany({
    where: { status: "ACTIVE", OR: [{ userLowId: userId }, { userHighId: userId }] },
    select: { userLowId: true, userHighId: true },
  });
  const friends = friendRows.map((f) => (f.userLowId === userId ? f.userHighId : f.userLowId));
  const now = new Date();
  const rows = await db.hangout.findMany({
    where: {
      hostId: { notIn: [...blocked] },
      ...(raw.hotspotId ? { hotspotId: raw.hotspotId } : {}),
      ...(raw.category ? { category: raw.category } : {}),
      ...(raw.mine
        ? { members: { some: { userId, status: { in: ["ACCEPTED", "REQUESTED"] } } } }
        : {
            status: "OPEN",
            endsAt: { gt: now },
            OR: [{ visibility: "MEMBERS" }, { hostId: { in: [userId, ...friends] } }],
          }),
    },
    include: {
      hotspot: { select: { id: true, name: true, isDemo: true } },
      members: {
        where: { status: { in: ["ACCEPTED", "REQUESTED"] } },
        select: { userId: true, status: true },
      },
    },
    orderBy: { startsAt: raw.mine ? "desc" : "asc" },
    take: 50,
  });
  const hostMinis = await miniProfiles([...new Set(rows.map((r) => r.hostId))]);
  return rows.map((h) => toCard(h, userId, hostMinis.get(h.hostId) ?? null));
}

type HangoutRow = Awaited<ReturnType<typeof db.hangout.findFirst>> & {
  hotspot: { id: string; name: string; isDemo: boolean } | null;
  members: { userId: string; status: string }[];
};
function toCard(
  h: NonNullable<HangoutRow>,
  userId: string,
  host: { displayName: string; photoUrl: string | null } | null,
) {
  const accepted = h.members.filter((m) => m.status === "ACCEPTED").length;
  const mine = h.members.find((m) => m.userId === userId);
  return {
    id: h.id,
    title: h.title,
    description: h.description,
    category: h.category,
    startsAt: h.startsAt,
    endsAt: h.endsAt,
    capacity: h.capacity,
    accepted,
    joinPolicy: h.joinPolicy,
    visibility: h.visibility,
    status: displayStatus(h, accepted),
    hotspot: h.hotspot,
    host: host ? { displayName: host.displayName, photoUrl: host.photoUrl } : null,
    isHost: h.hostId === userId,
    myStatus: mine?.status ?? null,
    quick: h.quick,
    isDemo: h.isDemo,
  };
}

export async function getHangout(userId: string, hangoutId: string) {
  await assertMember(userId, { mode: "HANGOUTS" });
  const h = await db.hangout.findUnique({
    where: { id: hangoutId },
    include: {
      hotspot: { select: { id: true, name: true, isDemo: true } },
      members: {
        where: { status: { in: ["ACCEPTED", "REQUESTED"] } },
        select: { userId: true, status: true, role: true },
      },
      conversation: { select: { id: true } },
    },
  });
  if (!h || !(await canViewHangout(userId, h)))
    throw new AppError("NOT_FOUND", "Hangout not found");
  const isHost = h.hostId === userId;
  const blocked = await blockedIds(userId);
  const me = h.members.find((m) => m.userId === userId);
  // Participant identities are visible to accepted members and the host; requests only to the host.
  const visibleMembers = h.members.filter(
    (m) =>
      !blocked.has(m.userId) &&
      (m.status === "ACCEPTED" ? isHost || me?.status === "ACCEPTED" : isHost),
  );
  const minis = await miniProfiles([h.hostId, ...visibleMembers.map((m) => m.userId)]);
  return {
    ...toCard(h, userId, minis.get(h.hostId) ?? null),
    conversationId: me?.status === "ACCEPTED" ? (h.conversation?.id ?? null) : null,
    participants: visibleMembers
      .filter((m) => m.status === "ACCEPTED")
      .map((m) => ({
        userId: m.userId,
        role: m.role,
        displayName: minis.get(m.userId)?.displayName ?? "",
        photoUrl: minis.get(m.userId)?.photoUrl ?? null,
      })),
    requests: isHost
      ? visibleMembers
          .filter((m) => m.status === "REQUESTED")
          .map((m) => ({
            userId: m.userId,
            displayName: minis.get(m.userId)?.displayName ?? "",
            photoUrl: minis.get(m.userId)?.photoUrl ?? null,
          }))
      : [],
  };
}

/** Capacity counts accepted members including the host and is enforced under a row lock. */
async function acceptMemberTx(tx: Tx, hangoutId: string, userId: string) {
  await lockKey(tx, `hangout:${hangoutId}`);
  const h = await tx.hangout.findUnique({
    where: { id: hangoutId },
    include: { conversation: true },
  });
  if (!h) throw new AppError("NOT_FOUND", "Hangout not found");
  if (h.status !== "OPEN" || h.endsAt < new Date())
    throw new AppError("CONFLICT", "This hangout isn't open");
  const accepted = await tx.hangoutMember.count({ where: { hangoutId, status: "ACCEPTED" } });
  if (accepted >= h.capacity) throw new AppError("LIMIT_REACHED", "This hangout is full");
  await tx.hangoutMember.upsert({
    where: { hangoutId_userId: { hangoutId, userId } },
    create: { hangoutId, userId, status: "ACCEPTED", decidedAt: new Date() },
    update: { status: "ACCEPTED", decidedAt: new Date() },
  });
  if (h.conversation)
    await tx.conversationMember.upsert({
      where: { conversationId_userId: { conversationId: h.conversation.id, userId } },
      create: { conversationId: h.conversation.id, userId },
      update: { status: "ACTIVE", leftAt: null },
    });
  return h;
}

export async function joinHangout(userId: string, hangoutId: string) {
  await assertMember(userId, { mode: "HANGOUTS" });
  await rateLimit(`hangout-join:${userId}`, 60, 3600);
  const out = await serializable(async (tx) => {
    const h = await tx.hangout.findUnique({ where: { id: hangoutId } });
    if (!h || !(await canViewHangout(userId, h, tx)))
      throw new AppError("NOT_FOUND", "Hangout not found");
    if (h.hostId === userId) throw new AppError("CONFLICT", "You're hosting this hangout");
    const existing = await tx.hangoutMember.findUnique({
      where: { hangoutId_userId: { hangoutId, userId } },
    });
    if (existing?.status === "REMOVED")
      throw new AppError("FORBIDDEN", "You can't rejoin this hangout");
    if (existing?.status === "ACCEPTED") return { status: "ACCEPTED" as const };
    if (existing?.status === "REQUESTED") return { status: "REQUESTED" as const };
    // Blocked by any accepted participant? Don't reveal who; just don't allow joining.
    const accepted = await tx.hangoutMember.findMany({
      where: { hangoutId, status: "ACCEPTED" },
      select: { userId: true },
    });
    const blocks = await tx.block.count({
      where: {
        OR: [
          { actorId: userId, targetId: { in: accepted.map((a) => a.userId) } },
          { targetId: userId, actorId: { in: accepted.map((a) => a.userId) } },
        ],
      },
    });
    if (blocks > 0) throw new AppError("CONFLICT", "You can't join this hangout");
    if (h.joinPolicy === "APPROVAL") {
      if (h.status !== "OPEN" || h.endsAt < new Date())
        throw new AppError("CONFLICT", "This hangout isn't open");
      await tx.hangoutMember.upsert({
        where: { hangoutId_userId: { hangoutId, userId } },
        create: { hangoutId, userId, status: "REQUESTED" },
        update: { status: "REQUESTED", decidedAt: null },
      });
      await notify(
        tx,
        h.hostId,
        "HANGOUT_UPDATE",
        hangoutId,
        `hreq:${hangoutId}:${userId}:${Date.now()}`,
      );
      return { status: "REQUESTED" as const };
    }
    await acceptMemberTx(tx, hangoutId, userId);
    await notify(
      tx,
      h.hostId,
      "HANGOUT_UPDATE",
      hangoutId,
      `hjoin:${hangoutId}:${userId}:${Date.now()}`,
    );
    return { status: "ACCEPTED" as const };
  });
  kickOutbox();
  return out;
}

async function requireHost(tx: Tx, userId: string, hangoutId: string) {
  const h = await tx.hangout.findUnique({ where: { id: hangoutId } });
  if (!h) throw new AppError("NOT_FOUND", "Hangout not found");
  if (h.hostId !== userId) throw new AppError("FORBIDDEN", "Only the host can do that");
  return h;
}

export async function decideRequest(
  hostId: string,
  hangoutId: string,
  memberId: string,
  decision: "approve" | "decline",
) {
  await assertMember(hostId, { mode: "HANGOUTS" });
  const out = await serializable(async (tx) => {
    await requireHost(tx, hostId, hangoutId);
    const m = await tx.hangoutMember.findUnique({
      where: { hangoutId_userId: { hangoutId, userId: memberId } },
    });
    if (m?.status !== "REQUESTED") throw new AppError("NOT_FOUND", "Request not found");
    if (decision === "decline") {
      await tx.hangoutMember.update({
        where: { id: m.id },
        data: { status: "DECLINED", decidedAt: new Date() },
      });
    } else {
      await acceptMemberTx(tx, hangoutId, memberId);
    }
    await notify(
      tx,
      memberId,
      "HANGOUT_UPDATE",
      hangoutId,
      `hdec:${hangoutId}:${memberId}:${Date.now()}`,
    );
    return { status: decision === "approve" ? "ACCEPTED" : "DECLINED" };
  });
  kickOutbox();
  return out;
}

export async function removeParticipant(hostId: string, hangoutId: string, memberId: string) {
  await db.$transaction(async (tx) => {
    await requireHost(tx, hostId, hangoutId);
    if (memberId === hostId) throw new AppError("VALIDATION", "Cancel the hangout instead");
    const m = await tx.hangoutMember.findUnique({
      where: { hangoutId_userId: { hangoutId, userId: memberId } },
    });
    if (!m || !["ACCEPTED", "REQUESTED"].includes(m.status))
      throw new AppError("NOT_FOUND", "Participant not found");
    await tx.hangoutMember.update({
      where: { id: m.id },
      data: { status: "REMOVED", decidedAt: new Date() },
    });
    await revokeChat(tx, hangoutId, memberId, "REMOVED");
  });
}

export async function leaveHangout(userId: string, hangoutId: string) {
  await db.$transaction(async (tx) => {
    const m = await tx.hangoutMember.findUnique({
      where: { hangoutId_userId: { hangoutId, userId } },
    });
    if (!m || !["ACCEPTED", "REQUESTED"].includes(m.status))
      throw new AppError("NOT_FOUND", "You're not in this hangout");
    if (m.role === "HOST") throw new AppError("VALIDATION", "Hosts can cancel the hangout instead");
    await tx.hangoutMember.update({
      where: { id: m.id },
      data: { status: "LEFT", decidedAt: new Date() },
    });
    await revokeChat(tx, hangoutId, userId, "LEFT");
  });
}

async function revokeChat(tx: Tx, hangoutId: string, userId: string, status: "LEFT" | "REMOVED") {
  const c = await tx.conversation.findUnique({ where: { hangoutId } });
  if (!c) return;
  await tx.conversationMember.updateMany({
    where: { conversationId: c.id, userId },
    data: { status, leftAt: new Date() },
  });
  await enqueue(tx, "conversation.updated", c.id, `hleave:${c.id}:${userId}:${Date.now()}`, {
    kind: "realtime",
    userIds: [userId],
    event: { type: "conversation.updated", conversationId: c.id },
  });
}

export async function cancelHangout(hostId: string, hangoutId: string) {
  await db.$transaction(async (tx) => {
    const h = await requireHost(tx, hostId, hangoutId);
    if (h.status === "CANCELLED") return;
    await tx.hangout.update({
      where: { id: hangoutId },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    const members = await tx.hangoutMember.findMany({
      where: { hangoutId, status: { in: ["ACCEPTED", "REQUESTED"] }, userId: { not: hostId } },
    });
    for (const m of members)
      await notify(tx, m.userId, "HANGOUT_UPDATE", hangoutId, `hcancel:${hangoutId}:${m.userId}`);
    await tx.conversation.updateMany({ where: { hangoutId }, data: { archivedAt: new Date() } });
  });
  kickOutbox();
}

/** Archive hangouts that have ended. Idempotent; run from the cron route. */
export async function archiveEndedHangouts() {
  const ended = await db.hangout.updateManyAndReturn({
    where: { status: "OPEN", endsAt: { lt: new Date() } },
    data: { status: "COMPLETED" },
    select: { id: true },
  });
  if (ended.length)
    await db.conversation.updateMany({
      where: { hangoutId: { in: ended.map((e) => e.id) } },
      data: { archivedAt: new Date() },
    });
  return ended.length;
}

export async function listHotspots() {
  return db.hotspot.findMany({
    where: { active: true },
    select: {
      id: true,
      slug: true,
      name: true,
      aliases: true,
      category: true,
      description: true,
      accessibilityNotes: true,
      mapX: true,
      mapY: true,
      isDemo: true,
    },
    orderBy: { name: "asc" },
  });
}
