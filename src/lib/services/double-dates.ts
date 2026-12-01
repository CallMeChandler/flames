import "server-only";
import { z } from "zod";
import { db, lockKey, serializable, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { assertMember } from "@/lib/authorization/actor";
import { isBlockedEither } from "@/lib/authorization/blocks";
import { notify } from "@/lib/notifications";
import { enqueue, kickOutbox } from "@/lib/notifications/outbox";
import type { DoubleDateRole } from "@/generated/prisma/enums";
import { miniProfiles } from "./profile-dto";
import { moderateText } from "./spark";

/**
 * Double Dates. Two existing Spark matches, connected by a Circle friendship between the
 * organizer and the friend. Rules:
 *  - All four people must accept. Nothing is created for anyone until they have.
 *  - Partners only see the other pair once everyone has accepted. Until then each person sees
 *    only the people they already know (their own match, and organizer ↔ friend).
 *  - A decline closes the plan for everyone without saying who declined.
 *  - Unmatch, unfriend or a block between any two of the four cancels it.
 *  - Unanswered plans expire after 7 days.
 */
const OPEN = ["PROPOSED", "CONFIRMED"] as const;
const EXPIRY_DAYS = 7;
const MAX_OPEN = 3;
const UNAVAILABLE = "This double date can't go ahead right now.";

function assertEnabled() {
  if (!env().FEATURE_DOUBLE_DATES)
    throw new AppError("FORBIDDEN", "Double dates aren't available yet");
}

const other = (m: { userLowId: string; userHighId: string }, me: string) =>
  m.userLowId === me ? m.userHighId : m.userLowId;

async function anyBlocked(tx: Tx, ids: string[]) {
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++)
      if (await isBlockedEither(ids[i]!, ids[j]!, tx)) return true;
  return false;
}

async function openCount(tx: Tx, userId: string) {
  return tx.doubleDateParticipant.count({
    where: { userId, response: { not: "DECLINED" }, doubleDate: { status: { in: [...OPEN] } } },
  });
}

export const createSchema = z.object({
  matchId: z.string().min(1),
  friendshipId: z.string().min(1),
  hotspotId: z.string().optional().nullable(),
  note: z.string().trim().max(200).optional().nullable(),
});

export async function createDoubleDate(userId: string, raw: unknown) {
  assertEnabled();
  const input = createSchema.parse(raw);
  await assertMember(userId, { mode: "SPARK" });
  await rateLimit(`double-date:${userId}`, 10, 86400);
  const note = input.note ? moderateText(input.note) : null;
  const out = await serializable(async (tx) => {
    await lockKey(tx, `double-date-user:${userId}`);
    const match = await tx.match.findUnique({ where: { id: input.matchId } });
    if (
      !match ||
      match.status !== "ACTIVE" ||
      (match.userLowId !== userId && match.userHighId !== userId)
    )
      throw new AppError("NOT_FOUND", "Match not found");
    const fr = await tx.friendship.findUnique({ where: { id: input.friendshipId } });
    if (!fr || fr.status !== "ACTIVE" || (fr.userLowId !== userId && fr.userHighId !== userId))
      throw new AppError("NOT_FOUND", "Friend not found");
    const partner = other(match, userId);
    const friend = other(fr, userId);
    if (friend === partner)
      throw new AppError("VALIDATION", "Pick a friend who isn't your date for this one");
    if (input.hotspotId) {
      const h = await tx.hotspot.findUnique({ where: { id: input.hotspotId } });
      if (!h?.active) throw new AppError("VALIDATION", "Pick an active campus spot");
    }
    if (await anyBlocked(tx, [userId, partner, friend]))
      throw new AppError("FORBIDDEN", UNAVAILABLE);
    if ((await openCount(tx, userId)) >= MAX_OPEN)
      throw new AppError(
        "LIMIT_REACHED",
        `You can have up to ${MAX_OPEN} double dates in progress`,
      );
    const dup = await tx.doubleDate.findFirst({
      where: {
        organizerMatchId: match.id,
        friendshipId: fr.id,
        status: { in: [...OPEN] },
      },
    });
    if (dup) throw new AppError("CONFLICT", "You've already invited this friend for this match");
    const dd = await tx.doubleDate.create({
      data: {
        organizerId: userId,
        organizerMatchId: match.id,
        friendshipId: fr.id,
        hotspotId: input.hotspotId ?? null,
        note,
        expiresAt: new Date(Date.now() + EXPIRY_DAYS * 86400_000),
        participants: {
          create: [
            { userId, role: "ORGANIZER", response: "ACCEPTED", respondedAt: new Date() },
            { userId: partner, role: "ORGANIZER_PARTNER" },
            { userId: friend, role: "FRIEND" },
          ],
        },
      },
    });
    // Only the friend hears about it now; partners are asked once the friend has said yes.
    await notify(tx, friend, "DOUBLE_DATE", dd.id, `dd:${dd.id}:invite`);
    return { id: dd.id };
  });
  kickOutbox();
  return out;
}

async function loadForResponse(tx: Tx, userId: string, id: string) {
  const dd = await tx.doubleDate.findUnique({ where: { id }, include: { participants: true } });
  const me = dd?.participants.find((p) => p.userId === userId);
  if (!dd || !me) throw new AppError("NOT_FOUND", "Double date not found");
  if (dd.status !== "PROPOSED") throw new AppError("CONFLICT", "This double date is closed");
  if (dd.expiresAt < new Date()) throw new AppError("CONFLICT", "This invitation has expired");
  if (me.response !== "PENDING") throw new AppError("CONFLICT", "You've already responded");
  return { dd, me };
}

async function close(
  tx: Tx,
  ddId: string,
  status: "DECLINED" | "CANCELLED" | "EXPIRED",
  exceptUserId?: string,
) {
  const dd = await tx.doubleDate.update({
    where: { id: ddId },
    data: { status, closedAt: new Date() },
    include: { participants: true, conversation: { select: { id: true } } },
  });
  if (dd.conversation) {
    await tx.conversation.update({
      where: { id: dd.conversation.id },
      data: { archivedAt: new Date() },
    });
    await tx.conversationMember.updateMany({
      where: { conversationId: dd.conversation.id },
      data: { status: "REMOVED", leftAt: new Date() },
    });
    await enqueue(tx, "conversation.updated", dd.conversation.id, `dd:${ddId}:closed:convo`, {
      kind: "realtime",
      userIds: dd.participants.map((p) => p.userId),
      event: { type: "conversation.updated", conversationId: dd.conversation.id },
    });
  }
  // Generic "there's an update" to everyone who had been told about it. Never who declined.
  for (const p of dd.participants) {
    if (p.userId === exceptUserId) continue;
    const told =
      p.role === "ORGANIZER" ||
      p.role === "FRIEND" ||
      (dd.friendMatchId !== null && p.role.endsWith("PARTNER"));
    if (told) await notify(tx, p.userId, "DOUBLE_DATE", ddId, `dd:${ddId}:${status}`);
  }
}

export const friendResponseSchema = z.object({
  accept: z.boolean(),
  matchId: z.string().optional(),
});

/** The friend says yes by choosing which of their own matches to bring, or declines. */
export async function respondAsFriend(userId: string, id: string, raw: unknown) {
  assertEnabled();
  const input = friendResponseSchema.parse(raw);
  await serializable(async (tx) => {
    await lockKey(tx, `double-date:${id}`);
    const { dd, me } = await loadForResponse(tx, userId, id);
    if (me.role !== "FRIEND") throw new AppError("FORBIDDEN", "Not your invitation to answer");
    if (!input.accept) {
      await tx.doubleDateParticipant.update({
        where: { id: me.id },
        data: { response: "DECLINED", respondedAt: new Date() },
      });
      return close(tx, dd.id, "DECLINED", userId);
    }
    await assertMember(userId, { mode: "SPARK" });
    if ((await openCount(tx, userId)) > MAX_OPEN)
      throw new AppError(
        "LIMIT_REACHED",
        `You can have up to ${MAX_OPEN} double dates in progress`,
      );
    const match = input.matchId
      ? await tx.match.findUnique({ where: { id: input.matchId } })
      : null;
    if (
      !match ||
      match.status !== "ACTIVE" ||
      (match.userLowId !== userId && match.userHighId !== userId)
    )
      throw new AppError("VALIDATION", "Choose one of your matches");
    const partner = other(match, userId);
    const ids = dd.participants.map((p) => p.userId);
    if (ids.includes(partner)) throw new AppError("VALIDATION", "Choose a different match");
    if (await anyBlocked(tx, [...ids, partner])) throw new AppError("FORBIDDEN", UNAVAILABLE);
    await tx.doubleDate.update({ where: { id: dd.id }, data: { friendMatchId: match.id } });
    await tx.doubleDateParticipant.update({
      where: { id: me.id },
      data: { response: "ACCEPTED", respondedAt: new Date() },
    });
    await tx.doubleDateParticipant.create({
      data: { doubleDateId: dd.id, userId: partner, role: "FRIEND_PARTNER" },
    });
    const organizerPartner = dd.participants.find((p) => p.role === "ORGANIZER_PARTNER")!;
    await notify(tx, organizerPartner.userId, "DOUBLE_DATE", dd.id, `dd:${dd.id}:ask`);
    await notify(tx, partner, "DOUBLE_DATE", dd.id, `dd:${dd.id}:ask`);
  });
  kickOutbox();
}

/** A partner accepts or declines. The fourth acceptance confirms and opens the group chat. */
export async function respondAsPartner(userId: string, id: string, accept: boolean) {
  assertEnabled();
  const out = await serializable(async (tx) => {
    await lockKey(tx, `double-date:${id}`);
    const { dd, me } = await loadForResponse(tx, userId, id);
    if (me.role !== "ORGANIZER_PARTNER" && me.role !== "FRIEND_PARTNER")
      throw new AppError("FORBIDDEN", "Not your invitation to answer");
    if (!dd.friendMatchId) throw new AppError("NOT_FOUND", "Double date not found");
    if (!accept) {
      await tx.doubleDateParticipant.update({
        where: { id: me.id },
        data: { response: "DECLINED", respondedAt: new Date() },
      });
      await close(tx, dd.id, "DECLINED", userId);
      return { confirmed: false, conversationId: null };
    }
    await assertMember(userId, { mode: "SPARK" });
    await tx.doubleDateParticipant.update({
      where: { id: me.id },
      data: { response: "ACCEPTED", respondedAt: new Date() },
    });
    const rows = await tx.doubleDateParticipant.findMany({ where: { doubleDateId: dd.id } });
    if (rows.length < 4 || rows.some((r) => r.response !== "ACCEPTED"))
      return { confirmed: false, conversationId: null };
    // Everyone said yes. Re-check that every underlying relationship still holds.
    const [m1, m2, fr] = await Promise.all([
      tx.match.findUnique({ where: { id: dd.organizerMatchId } }),
      tx.match.findUnique({ where: { id: dd.friendMatchId } }),
      tx.friendship.findUnique({ where: { id: dd.friendshipId } }),
    ]);
    const ids = rows.map((r) => r.userId);
    if (
      m1?.status !== "ACTIVE" ||
      m2?.status !== "ACTIVE" ||
      fr?.status !== "ACTIVE" ||
      (await anyBlocked(tx, ids))
    ) {
      await close(tx, dd.id, "CANCELLED");
      return { confirmed: false, conversationId: null };
    }
    await tx.doubleDate.update({
      where: { id: dd.id },
      data: { status: "CONFIRMED", confirmedAt: new Date() },
    });
    const convo = await tx.conversation.create({
      data: {
        kind: "DOUBLE_DATE",
        doubleDateId: dd.id,
        members: { create: ids.map((u) => ({ userId: u })) },
      },
    });
    await tx.message.create({
      data: {
        conversationId: convo.id,
        senderId: null,
        type: "SYSTEM",
        body: "Everyone's in. Plan somewhere public on campus, and look out for each other.",
        clientMessageId: `system:${dd.id}`,
      },
    });
    for (const u of ids) await notify(tx, u, "DOUBLE_DATE", dd.id, `dd:${dd.id}:confirmed`);
    return { confirmed: true, conversationId: convo.id };
  });
  kickOutbox();
  return out;
}

/** Any of the four can call it off. The chat closes for everyone. */
export async function cancelDoubleDate(userId: string, id: string) {
  assertEnabled();
  await serializable(async (tx) => {
    await lockKey(tx, `double-date:${id}`);
    const dd = await tx.doubleDate.findUnique({ where: { id }, include: { participants: true } });
    if (!dd || !dd.participants.some((p) => p.userId === userId))
      throw new AppError("NOT_FOUND", "Double date not found");
    if (!OPEN.includes(dd.status as (typeof OPEN)[number])) return;
    await close(tx, dd.id, "CANCELLED", userId);
  });
  kickOutbox();
}

/**
 * Called from unmatch, unfriend, block and account deletion (inside their transactions):
 * cancels every open double date that depends on the relationship or includes both people.
 */
export async function invalidateDoubleDates(
  tx: Tx,
  by: { matchId?: string; friendshipId?: string; users?: [string, string]; userId?: string },
) {
  const where = by.matchId
    ? { OR: [{ organizerMatchId: by.matchId }, { friendMatchId: by.matchId }] }
    : by.friendshipId
      ? { friendshipId: by.friendshipId }
      : by.users
        ? {
            AND: [
              { participants: { some: { userId: by.users[0] } } },
              { participants: { some: { userId: by.users[1] } } },
            ],
          }
        : { participants: { some: { userId: by.userId! } } };
  const open = await tx.doubleDate.findMany({
    where: { ...where, status: { in: [...OPEN] } },
    select: { id: true },
  });
  for (const d of open) await close(tx, d.id, "CANCELLED");
  return open.length;
}

export async function expireDoubleDates() {
  const stale = await db.doubleDate.findMany({
    where: { status: "PROPOSED", expiresAt: { lt: new Date() } },
    select: { id: true },
    take: 200,
  });
  for (const d of stale) await db.$transaction((tx) => close(tx, d.id, "EXPIRED"));
  if (stale.length) kickOutbox();
  return stale.length;
}

type Seat = {
  role: DoubleDateRole;
  you: boolean;
  response: "PENDING" | "ACCEPTED" | "DECLINED";
  person: { userId: string; displayName: string; photoUrl: string | null } | null;
  /** Shown instead of a person until everyone has accepted. */
  placeholder: string | null;
};

/** Which roles each role may see before confirmation: their own match, and organizer ↔ friend. */
const KNOWS: Record<DoubleDateRole, DoubleDateRole[]> = {
  ORGANIZER: ["ORGANIZER", "ORGANIZER_PARTNER", "FRIEND"],
  ORGANIZER_PARTNER: ["ORGANIZER_PARTNER", "ORGANIZER"],
  FRIEND: ["FRIEND", "FRIEND_PARTNER", "ORGANIZER"],
  FRIEND_PARTNER: ["FRIEND_PARTNER", "FRIEND"],
};

const COUNTERPART: Record<DoubleDateRole, DoubleDateRole> = {
  ORGANIZER: "FRIEND",
  FRIEND: "ORGANIZER",
  ORGANIZER_PARTNER: "ORGANIZER",
  FRIEND_PARTNER: "FRIEND",
};
/** Placeholder text may only use names the viewer already knows. */
function placeholder(
  role: DoubleDateRole,
  viewer: DoubleDateRole,
  name: (r: DoubleDateRole) => string | undefined,
) {
  const anchor = COUNTERPART[role];
  const anchorName = KNOWS[viewer].includes(anchor) ? name(anchor) : undefined;
  if (role === "ORGANIZER_PARTNER" || role === "FRIEND_PARTNER")
    return anchorName ? `${anchorName}'s date` : "Their friend's date";
  return anchorName ? `A friend of ${anchorName}` : "A friend";
}

export async function listDoubleDates(userId: string) {
  assertEnabled();
  await assertMember(userId);
  const rows = await db.doubleDate.findMany({
    where: {
      participants: { some: { userId } },
      OR: [
        { status: { in: [...OPEN] } },
        { closedAt: { gt: new Date(Date.now() - 7 * 86400_000) } },
      ],
    },
    include: { participants: true, conversation: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  const visible = rows.filter((d) => {
    const me = d.participants.find((p) => p.userId === userId)!;
    // Partners aren't involved until the friend has said yes.
    return !(me.role === "ORGANIZER_PARTNER" && !d.friendMatchId);
  });
  const minis = await miniProfiles([
    ...new Set(visible.flatMap((d) => d.participants.map((p) => p.userId))),
  ]);
  const hotspots = await db.hotspot.findMany({
    where: { id: { in: visible.map((d) => d.hotspotId).filter((x): x is string => !!x) } },
    select: { id: true, name: true },
  });
  return visible.map((d) => {
    const me = d.participants.find((p) => p.userId === userId)!;
    const confirmed = d.status === "CONFIRMED";
    const byRole = new Map(d.participants.map((p) => [p.role, p]));
    const name = (r: DoubleDateRole) => minis.get(byRole.get(r)?.userId ?? "")?.displayName;
    const seats: Seat[] = (
      ["ORGANIZER", "ORGANIZER_PARTNER", "FRIEND", "FRIEND_PARTNER"] as const
    ).map((role) => {
      const p = byRole.get(role);
      const known = confirmed || KNOWS[me.role].includes(role);
      return {
        role,
        you: p?.userId === userId,
        // Individual responses are only shown for people you know; never who declined.
        response: known && p && d.status === "PROPOSED" ? p.response : "PENDING",
        person: known && p ? minis.get(p.userId)! : null,
        placeholder: known ? null : placeholder(role, me.role, name),
      };
    });
    const pending =
      d.participants.filter((p) => p.response === "PENDING").length + (d.friendMatchId ? 0 : 1);
    return {
      id: d.id,
      status: d.status,
      myRole: me.role,
      myResponse: me.response,
      needsMyAnswer: d.status === "PROPOSED" && me.response === "PENDING",
      waitingOn: d.status === "PROPOSED" ? pending : 0,
      seats,
      note: d.note,
      hotspot: hotspots.find((h) => h.id === d.hotspotId)?.name ?? null,
      conversationId: confirmed ? (d.conversation?.id ?? null) : null,
      expiresAt: d.expiresAt,
    };
  });
}

/** Single entry point for responses; the server decides which kind from the caller's role. */
export async function respondToDoubleDate(userId: string, id: string, raw: unknown) {
  assertEnabled();
  const seat = await db.doubleDateParticipant.findUnique({
    where: { doubleDateId_userId: { doubleDateId: id, userId } },
  });
  if (!seat) throw new AppError("NOT_FOUND", "Double date not found");
  if (seat.role === "FRIEND") return respondAsFriend(userId, id, raw);
  if (seat.role === "ORGANIZER") throw new AppError("CONFLICT", "You've already responded");
  const { accept } = z.object({ accept: z.boolean() }).parse(raw);
  return respondAsPartner(userId, id, accept);
}
