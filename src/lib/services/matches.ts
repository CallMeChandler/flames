import "server-only";
import { invalidateDoubleDates } from "./double-dates";
import { canonicalPair, db, lockKey, type Tx } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { notify } from "@/lib/notifications";
import { enqueue } from "@/lib/notifications/outbox";
import { isBlockedEither } from "@/lib/authorization/blocks";
import { audit } from "@/lib/audit";
import { miniProfiles } from "./profile-dto";
import type { MatchSource } from "@/generated/prisma/enums";

export const pairLockKey = (a: string, b: string) => {
  const [lo, hi] = canonicalPair(a, b);
  return `pair:${lo}:${hi}`;
};

/**
 * Creates exactly one Spark match + DATING conversation for a pair, inside the caller's
 * transaction (which must already hold the pair lock). Idempotent: returns the existing match.
 */
export async function createMatchTx(tx: Tx, a: string, b: string, source: MatchSource) {
  const [lo, hi] = canonicalPair(a, b);
  const existing = await tx.match.findUnique({
    where: { userLowId_userHighId_mode: { userLowId: lo, userHighId: hi, mode: "SPARK" } },
  });
  if (existing) return { match: existing, created: false };
  const match = await tx.match.create({
    data: { userLowId: lo, userHighId: hi, mode: "SPARK", source },
  });
  const convo = await tx.conversation.create({
    data: {
      kind: "DATING",
      matchId: match.id,
      members: { create: [{ userId: lo }, { userId: hi }] },
    },
  });
  // Any other pending dating interest between the pair is settled silently. Crushes consumed by a
  // regular like are NOT revealed — a like never reciprocates a crush.
  await tx.like.updateMany({
    where: {
      status: "PENDING",
      OR: [
        { senderId: lo, recipientId: hi },
        { senderId: hi, recipientId: lo },
      ],
    },
    data: { status: "ACCEPTED", respondedAt: new Date() },
  });
  await tx.crush.updateMany({
    where: {
      status: "ACTIVE",
      OR: [
        { actorId: lo, targetId: hi },
        { actorId: hi, targetId: lo },
      ],
    },
    data: { status: "CONSUMED", consumedAt: new Date() },
  });
  for (const uid of [lo, hi]) await notify(tx, uid, "NEW_MATCH", convo.id, `match:${match.id}`);
  await enqueue(tx, "match.created", match.id, `match:rt:${match.id}`, {
    kind: "realtime",
    userIds: [lo, hi],
    event: { type: "match.created" },
  });
  await audit(tx, {
    actorId: null,
    action: "match.created",
    targetType: "match",
    targetId: match.id,
    metadata: { source },
  });
  return { match, created: true, conversationId: convo.id };
}

export async function listMatches(userId: string) {
  const matches = await db.match.findMany({
    where: { status: "ACTIVE", OR: [{ userLowId: userId }, { userHighId: userId }] },
    include: { conversation: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });
  const others = matches.map((m) => (m.userLowId === userId ? m.userHighId : m.userLowId));
  const minis = await miniProfiles(others);
  return matches.map((m, i) => ({
    id: m.id,
    createdAt: m.createdAt,
    conversationId: m.conversation?.id ?? null,
    other: minis.get(others[i]!)!,
  }));
}

/** Pending one-time celebrations for this user (only after the match is committed). */
export async function pendingReveals(userId: string) {
  const matches = await db.match.findMany({
    where: {
      status: "ACTIVE",
      createdAt: { gt: new Date(Date.now() - 14 * 86400_000) },
      OR: [
        { userLowId: userId, lowRevealSeenAt: null },
        { userHighId: userId, highRevealSeenAt: null },
      ],
    },
    include: { conversation: { select: { id: true } } },
    orderBy: { createdAt: "asc" },
    take: 3,
  });
  const others = matches.map((m) => (m.userLowId === userId ? m.userHighId : m.userLowId));
  const minis = await miniProfiles([userId, ...others]);
  return matches.map((m, i) => ({
    matchId: m.id,
    source: m.source,
    conversationId: m.conversation?.id ?? null,
    me: minis.get(userId)!,
    other: minis.get(others[i]!)!,
  }));
}

export async function markRevealSeen(userId: string, matchId: string) {
  const m = await db.match.findUnique({ where: { id: matchId } });
  if (!m || (m.userLowId !== userId && m.userHighId !== userId))
    throw new AppError("NOT_FOUND", "Match not found");
  await db.match.update({
    where: { id: matchId },
    data:
      m.userLowId === userId
        ? { lowRevealSeenAt: m.lowRevealSeenAt ?? new Date() }
        : { highRevealSeenAt: m.highRevealSeenAt ?? new Date() },
  });
}

/** Unmatch revokes chat access for both and removes each from the other's discovery. */
export async function unmatch(userId: string, matchId: string) {
  await db.$transaction(async (tx) => {
    const m = await tx.match.findUnique({
      where: { id: matchId },
      include: { conversation: true },
    });
    if (!m || (m.userLowId !== userId && m.userHighId !== userId))
      throw new AppError("NOT_FOUND", "Match not found");
    if (m.status === "UNMATCHED") return;
    await tx.match.update({
      where: { id: matchId },
      data: { status: "UNMATCHED", unmatchedAt: new Date(), unmatchedById: userId },
    });
    await invalidateDoubleDates(tx, { matchId });
    if (m.conversation) {
      await tx.conversationMember.updateMany({
        where: { conversationId: m.conversation.id },
        data: { status: "REMOVED", leftAt: new Date() },
      });
      await tx.conversation.update({
        where: { id: m.conversation.id },
        data: { archivedAt: new Date() },
      });
      await enqueue(tx, "conversation.updated", m.conversation.id, `unmatch:${matchId}`, {
        kind: "realtime",
        userIds: [m.userLowId, m.userHighId],
        event: { type: "conversation.updated", conversationId: m.conversation.id },
      });
    }
  });
}

export async function assertNotBlocked(a: string, b: string, tx?: Tx) {
  if (await isBlockedEither(a, b, tx))
    throw new AppError("NOT_FOUND", "This profile isn't available");
}
export { lockKey };
