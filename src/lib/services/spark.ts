import "server-only";
import { z } from "zod";
import { db, lockKey, serializable } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { assertMember } from "@/lib/authorization/actor";
import { kickOutbox } from "@/lib/notifications/outbox";
import { notify } from "@/lib/notifications";
import { campusDay } from "@/lib/eligibility/rules";
import {
  compatibility,
  decodeCursor,
  paginate,
  rankScore,
  sortRanked,
  stableJitter,
} from "@/lib/matching/score";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { LIKE_COMMENT_MAX, STICKERS, type StickerSlug } from "@/lib/validation/domain";
import { canSee, loadFeatures, visibleUserIds, type DiscoveryMode } from "./visibility";
import { miniProfiles, profileCards } from "./profile-dto";
import { createMatchTx, pairLockKey } from "./matches";

// ───────────── Discovery ─────────────

export async function discover(
  viewerId: string,
  mode: DiscoveryMode,
  rawCursor?: string | null,
  limit = 10,
) {
  await assertMember(viewerId, { mode });
  const ids = await visibleUserIds(viewerId, mode);
  const ranked = await rank(viewerId, ids, mode);
  const { page, nextCursor } = paginate(
    ranked,
    decodeCursor(rawCursor),
    Math.min(Math.max(limit, 1), 20),
  );
  await touchActivity(viewerId);
  const cards = await profileCards(page.map((p) => p.userId));
  return { items: cards, nextCursor };
}

async function rank(viewerId: string, ids: string[], mode: DiscoveryMode) {
  if (ids.length === 0) return [];
  const features = await loadFeatures([viewerId, ...ids], mode);
  const me = features.get(viewerId)!;
  const incoming =
    mode === "SPARK"
      ? await db.like.groupBy({
          by: ["recipientId"],
          where: { recipientId: { in: ids }, status: "PENDING" },
          _count: true,
        })
      : await db.friendRequest.groupBy({
          by: ["recipientId"],
          where: { recipientId: { in: ids }, status: "PENDING" },
          _count: true,
        });
  const pending = new Map(incoming.map((r) => [r.recipientId, r._count]));
  const day = campusDay();
  return sortRanked(
    ids.map((id) => ({
      userId: id,
      score: rankScore(
        compatibility(me, features.get(id)!),
        stableJitter(viewerId, id, day),
        pending.get(id) ?? 0,
      ),
    })),
  );
}

async function touchActivity(userId: string) {
  const today = new Date(`${campusDay()}T00:00:00Z`);
  await db.profile.updateMany({
    where: { userId, OR: [{ lastActiveDay: null }, { lastActiveDay: { lt: today } }] },
    data: { lastActiveDay: today },
  });
}

/** One recommendation per member per campus-local day. Idempotent. */
export async function dailySpark(viewerId: string) {
  await assertMember(viewerId, { mode: "SPARK" });
  const day = campusDay();
  let row = await db.dailySpark.findUnique({ where: { userId_day: { userId: viewerId, day } } });
  if (!row) {
    const recent = await db.dailySpark.findMany({
      where: { userId: viewerId },
      orderBy: { createdAt: "desc" },
      take: 14,
    });
    const seen = new Set(recent.map((r) => r.recommendedUserId).filter(Boolean) as string[]);
    const ranked = await rank(viewerId, await visibleUserIds(viewerId, "SPARK"), "SPARK");
    const pick = ranked.find((r) => !seen.has(r.userId)) ?? null;
    row = await db.dailySpark.upsert({
      where: { userId_day: { userId: viewerId, day } },
      create: { userId: viewerId, day, recommendedUserId: pick?.userId ?? null },
      update: {},
    });
  }
  if (!row.recommendedUserId) return { day, profile: null };
  // Re-validate: if they're no longer visible (blocked, paused, liked already), show nothing.
  if (!(await canSee(viewerId, row.recommendedUserId, "SPARK", false)))
    return { day, profile: null };
  const [card] = await profileCards([row.recommendedUserId]);
  return { day, profile: card ?? null };
}

// ───────────── Passes ─────────────

export async function pass(actorId: string, raw: unknown) {
  const input = z
    .object({ targetId: z.string().min(1), mode: z.enum(["SPARK", "CIRCLE"]) })
    .parse(raw);
  await assertMember(actorId, { mode: input.mode });
  if (input.targetId === actorId) throw new AppError("VALIDATION", "Invalid target");
  await db.pass.upsert({
    where: { actorId_targetId_mode: { actorId, targetId: input.targetId, mode: input.mode } },
    create: {
      actorId,
      targetId: input.targetId,
      mode: input.mode,
      expiresAt: new Date(Date.now() + 90 * 86400_000),
    },
    update: { createdAt: new Date(), expiresAt: new Date(Date.now() + 90 * 86400_000) },
  });
}

/** Turns back to someone you skipped. Only ever touches your own pass. */
export async function undoPass(actorId: string, raw: unknown) {
  const input = z
    .object({ targetId: z.string().min(1), mode: z.enum(["SPARK", "CIRCLE"]) })
    .parse(raw);
  await assertMember(actorId, { mode: input.mode });
  await db.pass.deleteMany({
    where: { actorId, targetId: input.targetId, mode: input.mode },
  });
}

// ───────────── Likes ─────────────

export const likeSchema = z
  .object({
    recipientId: z.string().min(1),
    targetPhotoId: z.string().optional(),
    targetPromptAnswerId: z.string().optional(),
    comment: z.string().trim().max(LIKE_COMMENT_MAX).optional(),
    /** Which sticker, and where its centre sits on the photo or answer (percent). */
    sticker: z
      .object({
        slug: z.enum(STICKERS),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
      })
      .optional(),
  })
  .refine(
    (v) => !!v.targetPhotoId !== !!v.targetPromptAnswerId,
    "Like exactly one photo or prompt",
  );

export async function sendLike(senderId: string, raw: unknown) {
  const input = likeSchema.parse(raw);
  await assertMember(senderId, { mode: "SPARK" });
  await rateLimit(`like:${senderId}`, 100, 86400);
  if (!(await canSee(senderId, input.recipientId, "SPARK")))
    throw new AppError("NOT_FOUND", "This profile isn't available");
  if (input.targetPhotoId) {
    const ph = await db.photo.findUnique({ where: { id: input.targetPhotoId } });
    if (!ph || ph.ownerId !== input.recipientId || ph.status !== "APPROVED")
      throw new AppError("VALIDATION", "Invalid photo");
  } else {
    const pa = await db.promptAnswer.findUnique({ where: { id: input.targetPromptAnswerId! } });
    if (!pa || pa.userId !== input.recipientId) throw new AppError("VALIDATION", "Invalid prompt");
  }
  const comment = input.comment ? moderateText(input.comment) : null;

  const result = await serializable(async (tx) => {
    await lockKey(tx, pairLockKey(senderId, input.recipientId));
    const reverse = await tx.like.findFirst({
      where: { senderId: input.recipientId, recipientId: senderId, status: "PENDING" },
    });
    if (reverse) {
      // They already liked you: liking back is an acceptance and creates the match.
      const m = await createMatchTx(tx, senderId, input.recipientId, "LIKE");
      return { status: "matched" as const, matchId: m.match.id };
    }
    const dup = await tx.like.findFirst({
      where: { senderId, recipientId: input.recipientId, status: "PENDING" },
    });
    if (dup) throw new AppError("CONFLICT", "You've already liked this profile");
    const like = await tx.like.create({
      data: {
        senderId,
        recipientId: input.recipientId,
        targetPhotoId: input.targetPhotoId ?? null,
        targetPromptAnswerId: input.targetPromptAnswerId ?? null,
        comment,
        sticker: input.sticker?.slug ?? null,
        stickerX: input.sticker ? Math.round(input.sticker.x) : null,
        stickerY: input.sticker ? Math.round(input.sticker.y) : null,
      },
    });
    await notify(tx, input.recipientId, "NEW_LIKE", null, `like:${like.id}`);
    return { status: "sent" as const, likeId: like.id };
  });
  kickOutbox();
  return result;
}

export async function incomingLikes(userId: string) {
  await assertMember(userId, { mode: "SPARK" });
  const likes = await db.like.findMany({
    where: { recipientId: userId, status: "PENDING" },
    orderBy: { createdAt: "desc" },
    include: { targetPhoto: true, targetPromptAnswer: { include: { prompt: true } } },
    take: 50,
  });
  // Only show senders who are still eligible, visible and unblocked (incognito senders revealed themselves by liking).
  const visible = new Set(
    await visibleUserIds(userId, "SPARK", {
      only: likes.map((l) => l.senderId),
      ignoreInteractions: true,
    }),
  );
  const shown = likes.filter((l) => visible.has(l.senderId));
  const cards = await profileCards(shown.map((l) => l.senderId));
  // The recipient sees their own photo with the sticker where it was stuck. Own photos only.
  const s = storage();
  const photoUrls = new Map<string, string>();
  for (const l of shown)
    if (l.targetPhoto && l.targetPhoto.ownerId === userId && l.targetPhoto.status === "APPROVED")
      photoUrls.set(l.targetPhoto.id, await s.readUrl(l.targetPhoto.objectKey, READ_URL_TTL));
  return shown.map((l) => ({
    id: l.id,
    createdAt: l.createdAt,
    comment: l.comment,
    sticker:
      l.sticker && (STICKERS as readonly string[]).includes(l.sticker)
        ? { slug: l.sticker as StickerSlug, x: l.stickerX ?? 50, y: l.stickerY ?? 50 }
        : null,
    target: l.targetPhotoId
      ? {
          kind: "photo" as const,
          photoId: l.targetPhotoId,
          url: photoUrls.get(l.targetPhotoId) ?? null,
        }
      : {
          kind: "prompt" as const,
          question: l.targetPromptAnswer?.prompt.text ?? "",
          answer: l.targetPromptAnswer?.answer ?? "",
        },
    profile: cards.find((c) => c.userId === l.senderId)!,
  }));
}

export async function respondToLike(userId: string, likeId: string, action: "accept" | "dismiss") {
  await assertMember(userId, { mode: "SPARK" });
  const like = await db.like.findUnique({ where: { id: likeId } });
  if (!like || like.recipientId !== userId) throw new AppError("NOT_FOUND", "Like not found");
  if (action === "dismiss") {
    await db.like.updateMany({
      where: { id: likeId, status: "PENDING" },
      data: { status: "DISMISSED", respondedAt: new Date() },
    });
    return { status: "dismissed" as const };
  }
  if (!(await canSee(userId, like.senderId, "SPARK")))
    throw new AppError("NOT_FOUND", "This profile isn't available");
  const out = await serializable(async (tx) => {
    await lockKey(tx, pairLockKey(userId, like.senderId));
    const fresh = await tx.like.findUnique({ where: { id: likeId } });
    if (fresh?.status !== "PENDING")
      throw new AppError("CONFLICT", "This like is no longer pending");
    const m = await createMatchTx(tx, userId, like.senderId, "LIKE");
    return { status: "matched" as const, matchId: m.match.id };
  });
  kickOutbox();
  return out;
}

// ───────────── Crush ─────────────

/** Own outbound active crushes only. Incoming crush state is never exposed anywhere. */
export async function listCrushes(userId: string) {
  await assertMember(userId, { mode: "SPARK" });
  const rows = await db.crush.findMany({
    where: { actorId: userId, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
  });
  const minis = await miniProfiles(rows.map((r) => r.targetId));
  return {
    max: env().CRUSH_MAX_ACTIVE,
    items: rows.map((r) => ({ id: r.id, createdAt: r.createdAt, profile: minis.get(r.targetId)! })),
  };
}

/**
 * Adds a confidential crush. The response is identical whether or not the other person has a
 * crush on you — unless it is mutual, in which case both are atomically matched.
 * Concurrency: per-actor lock enforces the active limit; the pair lock serialises reciprocal adds
 * so exactly one match/conversation is created.
 */
export async function addCrush(actorId: string, raw: unknown) {
  const { targetId } = z.object({ targetId: z.string().min(1) }).parse(raw);
  await assertMember(actorId, { mode: "SPARK" });
  await rateLimit(`crush:${actorId}`, 30, 86400);
  if (targetId === actorId) throw new AppError("VALIDATION", "Invalid selection");
  if (!(await canSee(actorId, targetId, "SPARK")))
    throw new AppError("NOT_FOUND", "This profile isn't available");
  const max = env().CRUSH_MAX_ACTIVE;

  const result = await serializable(async (tx) => {
    await lockKey(tx, `crush-actor:${actorId}`);
    await lockKey(tx, pairLockKey(actorId, targetId));
    const existingMatch = await tx.match.findFirst({
      where: {
        mode: "SPARK",
        OR: [
          { userLowId: actorId, userHighId: targetId },
          { userLowId: targetId, userHighId: actorId },
        ],
      },
    });
    if (existingMatch) throw new AppError("CONFLICT", "You're already connected with this person");
    const mine = await tx.crush.findUnique({ where: { actorId_targetId: { actorId, targetId } } });
    if (mine?.status === "ACTIVE") return { status: "added" as const };
    const active = await tx.crush.count({ where: { actorId, status: "ACTIVE" } });
    if (active >= max)
      throw new AppError("LIMIT_REACHED", `You can have up to ${max} crushes at a time`);
    await tx.crush.upsert({
      where: { actorId_targetId: { actorId, targetId } },
      create: { actorId, targetId, status: "ACTIVE" },
      update: { status: "ACTIVE", consumedAt: null, createdAt: new Date() },
    });
    const theirs = await tx.crush.findUnique({
      where: { actorId_targetId: { actorId: targetId, targetId: actorId } },
    });
    if (theirs?.status !== "ACTIVE") return { status: "added" as const };
    // Mutual. Re-check blocks within the transaction; eligibility was re-checked above for the
    // actor's view and is re-checked for the other side below.
    const blocked = await tx.block.count({
      where: {
        OR: [
          { actorId, targetId },
          { actorId: targetId, targetId: actorId },
        ],
      },
    });
    if (blocked) return { status: "added" as const };
    return { status: "pending_mutual_check" as const };
  });

  if (result.status !== "pending_mutual_check") return { status: "added" as const };
  // Eligibility for the other direction (their prefs/visibility may have changed since they added).
  if (!(await canSee(targetId, actorId, "SPARK"))) return { status: "added" as const };
  const reveal = await serializable(async (tx) => {
    await lockKey(tx, pairLockKey(actorId, targetId));
    const both = await tx.crush.count({
      where: {
        status: "ACTIVE",
        OR: [
          { actorId, targetId },
          { actorId: targetId, targetId: actorId },
        ],
      },
    });
    if (both !== 2) {
      const already = await tx.match.findFirst({
        where: {
          mode: "SPARK",
          OR: [
            { userLowId: actorId, userHighId: targetId },
            { userLowId: targetId, userHighId: actorId },
          ],
        },
      });
      return already
        ? { status: "matched" as const, matchId: already.id }
        : { status: "added" as const };
    }
    const m = await createMatchTx(tx, actorId, targetId, "CRUSH");
    return { status: "matched" as const, matchId: m.match.id };
  });
  kickOutbox();
  return reveal;
}

export async function removeCrush(actorId: string, crushId: string) {
  const c = await db.crush.findUnique({ where: { id: crushId } });
  if (!c || c.actorId !== actorId) throw new AppError("NOT_FOUND", "Not found");
  await db.crush.updateMany({
    where: { id: crushId, status: "ACTIVE" },
    data: { status: "REMOVED" },
  });
}

/** Search limited to people the actor can already see in Spark. No email/roll-number lookup. */
export async function searchCrushCandidates(actorId: string, q: string) {
  await assertMember(actorId, { mode: "SPARK" });
  const term = q.trim();
  if (term.length < 2) return [];
  const ids = await visibleUserIds(actorId, "SPARK", { ignoreInteractions: true });
  const matching = await db.profile.findMany({
    where: { userId: { in: ids }, displayName: { startsWith: term, mode: "insensitive" } },
    select: { userId: true },
    take: 10,
  });
  const minis = await miniProfiles(matching.map((m) => m.userId));
  return [...minis.values()];
}

// ───────────── Text moderation ─────────────

const BLOCKED_PATTERNS = [
  /\b(sell|selling|buy|dealer|supply|plug)\b.{0,20}\b(weed|ganja|charas|hash|pills|molly|mdma|lsd|coke)\b/i,
];
/** Minimal server-side screen for short public text (like comments). Real moderation is human. */
export function moderateText(text: string): string {
  if (BLOCKED_PATTERNS.some((r) => r.test(text)))
    throw new AppError("VALIDATION", "That message isn't allowed on FLAMES");
  return text;
}
