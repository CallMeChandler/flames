import "server-only";
import { z } from "zod";
import { db, lockKey, serializable } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { audit } from "@/lib/audit";
import { assertMember } from "@/lib/authorization/actor";
import { blockedIds, isBlockedEither } from "@/lib/authorization/blocks";
import { notify } from "@/lib/notifications";
import { kickOutbox } from "@/lib/notifications/outbox";
import { miniProfiles } from "./profile-dto";
import { moderateText } from "./spark";
import { createFriendshipTx } from "./circle";
import { pairLockKey } from "./matches";

/**
 * Missed Connections — moderated, event-based, no tracking.
 *  - A post is anchored to a hangout the author actually attended (accepted member or host),
 *    and only that hangout's other accepted attendees can see it. There is no location- or
 *    time-of-day-based posting ("saw you at the library"), so nobody can be tracked.
 *  - Contact details and social handles are refused. Appearance descriptions are flagged for
 *    the moderator. Every post is reviewed by staff before anyone else sees it.
 *  - Posts are anonymous to readers. An attendee who taps "That might be me" reveals themselves
 *    to the author only. If the author accepts, they're connected (friendship + chat).
 *  - Posting closes 72 hours after the hangout ends; approved posts expire after 7 days.
 */
const POST_WINDOW_HOURS = 72;
const VISIBLE_DAYS = 7;

function assertEnabled() {
  if (!env().FEATURE_MISSED_CONNECTIONS)
    throw new AppError("FORBIDDEN", "Missed connections aren't available yet");
}

const CONTACT = [
  /(\+?\d[\d\s().-]{7,}\d)/, // phone numbers
  /[\w.+-]+@[\w-]+\.[\w.]+/, // emails
  /(^|\s)@[\w.]{2,}/, // @handles
  /\b(https?:\/\/|www\.)\S+/i,
  /\b(insta(gram)?|snap(chat)?|whats\s?app|telegram|wa\.me|ig|discord)\b/i,
];
const APPEARANCE =
  /\b(wear(ing)?|wore|shirt|t-?shirt|top|dress|hoodie|jacket|kurta|saree|sari|jeans|hair|glasses|specs|tall|short|beard|tattoo|eyes|skin|fair|dark|blonde|piercing|cap|hat)\b/i;

export function screenMissedConnection(text: string) {
  const body = moderateText(text.trim());
  if (CONTACT.some((r) => r.test(body)))
    throw new AppError(
      "VALIDATION",
      "Leave out contact details and social handles. If they reply, you can talk in FLAMES.",
    );
  return { body, flagged: APPEARANCE.test(body) };
}

async function attended(userId: string, hangoutId: string) {
  const m = await db.hangoutMember.findUnique({
    where: { hangoutId_userId: { hangoutId, userId } },
  });
  return m?.status === "ACCEPTED";
}

export const postSchema = z.object({ body: z.string().trim().min(10).max(280) });

export async function createMissedConnection(userId: string, hangoutId: string, raw: unknown) {
  assertEnabled();
  const input = postSchema.parse(raw);
  await assertMember(userId, { mode: "HANGOUTS" });
  await rateLimit(`missed-connection:${userId}`, 3, 7 * 86400);
  const h = await db.hangout.findUnique({ where: { id: hangoutId } });
  if (!h || !(await attended(userId, hangoutId)))
    throw new AppError("NOT_FOUND", "Hangout not found");
  if (h.status === "CANCELLED") throw new AppError("FORBIDDEN", "This hangout was cancelled");
  const now = Date.now();
  if (h.startsAt.getTime() > now)
    throw new AppError("VALIDATION", "You can post once the hangout has started");
  if (h.endsAt.getTime() + POST_WINDOW_HOURS * 3600_000 < now)
    throw new AppError("VALIDATION", "Posting closes 3 days after a hangout ends");
  const { body, flagged } = screenMissedConnection(input.body);
  const existing = await db.missedConnection.findUnique({
    where: { hangoutId_authorId: { hangoutId, authorId: userId } },
  });
  if (existing) throw new AppError("CONFLICT", "You've already posted for this hangout");
  const post = await db.missedConnection.create({
    data: { authorId: userId, hangoutId, body, flagged },
    select: { id: true, status: true },
  });
  await audit(db, {
    actorId: userId,
    action: "missed_connection.created",
    targetType: "missed_connection",
    targetId: post.id,
    metadata: { flagged },
  });
  return post;
}

/** What an attendee sees on a hangout page. Non-attendees get NOT_FOUND. */
export async function missedConnectionsForHangout(userId: string, hangoutId: string) {
  assertEnabled();
  await assertMember(userId, { mode: "HANGOUTS" });
  const h = await db.hangout.findUnique({ where: { id: hangoutId } });
  if (!h || !(await attended(userId, hangoutId)))
    throw new AppError("NOT_FOUND", "Hangout not found");
  const blocked = await blockedIds(userId);
  const now = new Date();
  const rows = await db.missedConnection.findMany({
    where: { hangoutId },
    include: { replies: true },
    orderBy: { createdAt: "desc" },
  });
  const mine = rows.find((r) => r.authorId === userId) ?? null;
  const visibleReplies =
    mine?.status === "APPROVED"
      ? mine.replies.filter((r) => r.status !== "DISMISSED" && !blocked.has(r.responderId))
      : [];
  const minis = await miniProfiles(visibleReplies.map((r) => r.responderId));
  const nowMs = now.getTime();
  return {
    canPost:
      !mine &&
      h.status !== "CANCELLED" &&
      h.startsAt.getTime() <= nowMs &&
      h.endsAt.getTime() + POST_WINDOW_HOURS * 3600_000 >= nowMs,
    mine: mine
      ? {
          id: mine.id,
          body: mine.body,
          status: mine.status,
          replies: visibleReplies.map((r) => ({
            id: r.id,
            status: r.status,
            person: minis.get(r.responderId)!,
          })),
        }
      : null,
    posts: rows
      .filter(
        (r) =>
          r.authorId !== userId &&
          r.status === "APPROVED" &&
          (!r.expiresAt || r.expiresAt > now) &&
          !blocked.has(r.authorId),
      )
      .map((r) => ({
        id: r.id,
        body: r.body,
        createdAt: r.createdAt,
        // Readers never learn who wrote it; they only see whether they've responded.
        myReply: r.replies.find((x) => x.responderId === userId)?.status ?? null,
      })),
  };
}

/** "That might be me": reveals the responder to the author only. */
export async function replyToMissedConnection(userId: string, postId: string) {
  assertEnabled();
  await assertMember(userId, { mode: "HANGOUTS" });
  await rateLimit(`mc-reply:${userId}`, 20, 86400);
  const post = await db.missedConnection.findUnique({ where: { id: postId } });
  if (
    !post ||
    post.authorId === userId ||
    post.status !== "APPROVED" ||
    (post.expiresAt && post.expiresAt < new Date()) ||
    !(await attended(userId, post.hangoutId)) ||
    (await isBlockedEither(userId, post.authorId))
  )
    throw new AppError("NOT_FOUND", "Post not found");
  await db.$transaction(async (tx) => {
    const existing = await tx.missedConnectionReply.findUnique({
      where: { postId_responderId: { postId, responderId: userId } },
    });
    if (existing) return;
    const r = await tx.missedConnectionReply.create({ data: { postId, responderId: userId } });
    await notify(tx, post.authorId, "MISSED_CONNECTION", post.hangoutId, `mc:${r.id}`);
  });
  kickOutbox();
}

export async function withdrawReply(userId: string, postId: string) {
  assertEnabled();
  await db.missedConnectionReply.deleteMany({
    where: { postId, responderId: userId, status: "PENDING" },
  });
}

/** The author accepts (connect + chat) or dismisses a responder. Dismissal is silent. */
export async function decideReply(userId: string, replyId: string, accept: boolean) {
  assertEnabled();
  await assertMember(userId);
  const out = await serializable(async (tx) => {
    const r = await tx.missedConnectionReply.findUnique({
      where: { id: replyId },
      include: { post: true },
    });
    if (!r || r.post.authorId !== userId || r.post.status !== "APPROVED")
      throw new AppError("NOT_FOUND", "Not found");
    if (r.status !== "PENDING") throw new AppError("CONFLICT", "Already decided");
    if (await isBlockedEither(userId, r.responderId, tx))
      throw new AppError("NOT_FOUND", "Not found");
    await lockKey(tx, `friend:${pairLockKey(userId, r.responderId)}`);
    await tx.missedConnectionReply.update({
      where: { id: r.id },
      data: { status: accept ? "ACCEPTED" : "DISMISSED", decidedAt: new Date() },
    });
    if (!accept) return { conversationId: null };
    const f = await createFriendshipTx(tx, userId, r.responderId);
    const convo = await tx.conversation.findUnique({ where: { friendshipId: f.id } });
    return { conversationId: convo?.id ?? null };
  });
  kickOutbox();
  return out;
}

export async function deleteOwnMissedConnection(userId: string, postId: string) {
  assertEnabled();
  const post = await db.missedConnection.findUnique({ where: { id: postId } });
  if (!post || post.authorId !== userId) throw new AppError("NOT_FOUND", "Post not found");
  await db.missedConnection.delete({ where: { id: postId } });
}

// ───────── Staff review ─────────

export async function missedConnectionQueue(staffId: string) {
  assertEnabled();
  const rows = await db.missedConnection.findMany({
    where: { status: "PENDING" },
    orderBy: [{ flagged: "desc" }, { createdAt: "asc" }],
    take: 50,
    include: { hangout: { select: { title: true } } },
  });
  await audit(db, {
    actorId: staffId,
    action: "admin.view_missed_connections",
    targetType: "missed_connection",
    metadata: { count: rows.length },
  });
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    flagged: r.flagged,
    hangoutTitle: r.hangout.title,
    authorId: r.authorId,
    createdAt: r.createdAt,
  }));
}

export async function decideMissedConnection(
  staffId: string,
  postId: string,
  decision: "approve" | "reject",
  reasonCode: string,
) {
  assertEnabled();
  await db.$transaction(async (tx) => {
    const p = await tx.missedConnection.findUnique({ where: { id: postId } });
    if (!p || p.status !== "PENDING") throw new AppError("NOT_FOUND", "Post not in review");
    if (p.authorId === staffId) throw new AppError("FORBIDDEN", "You can't review your own post");
    await tx.missedConnection.update({
      where: { id: postId },
      data: {
        status: decision === "approve" ? "APPROVED" : "REJECTED",
        reviewedById: staffId,
        reviewedAt: new Date(),
        expiresAt: decision === "approve" ? new Date(Date.now() + VISIBLE_DAYS * 86400_000) : null,
      },
    });
    await tx.moderationAction.create({
      data: {
        moderatorId: staffId,
        targetUserId: p.authorId,
        action: `missed_connection.${decision}`,
        reasonCode,
      },
    });
    await audit(tx, {
      actorId: staffId,
      action: `missed_connection.${decision}`,
      targetType: "missed_connection",
      targetId: postId,
      metadata: { reasonCode },
    });
    await notify(tx, p.authorId, "MISSED_CONNECTION", p.hangoutId, `mc-review:${postId}`);
  });
  kickOutbox();
}

export async function expireMissedConnections() {
  const r = await db.missedConnection.updateMany({
    where: { status: "APPROVED", expiresAt: { lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return r.count;
}
