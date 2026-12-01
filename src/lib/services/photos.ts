import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { newObjectKey, READ_URL_TTL, storage, UPLOAD_URL_TTL } from "@/lib/storage";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES, sanitizeImage } from "@/lib/storage/image";
import { PHOTO_MAX, PHOTO_MIN } from "@/lib/validation/domain";
import { audit } from "@/lib/audit";

const LIVE_STATUSES = ["QUARANTINED", "PENDING_REVIEW", "APPROVED"] as const;

export const uploadIntentSchema = z.object({
  mimeType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES, "Photos must be 10 MB or smaller"),
});

/** Step 1: reserve a quarantined object key and hand back a short-lived upload URL. */
export async function createUploadIntent(userId: string, raw: unknown) {
  const input = uploadIntentSchema.parse(raw);
  await rateLimit(`upload:${userId}`, 30, 3600);
  const count = await db.photo.count({
    where: { ownerId: userId, status: { in: [...LIVE_STATUSES] } },
  });
  if (count >= PHOTO_MAX)
    throw new AppError("LIMIT_REACHED", `You can have up to ${PHOTO_MAX} photos`);
  // Abandoned quarantine uploads older than an hour are cleaned up opportunistically.
  await cleanupStaleQuarantine(userId);
  const key = newObjectKey("quarantine");
  const photo = await db.photo.create({
    data: {
      ownerId: userId,
      objectKey: key,
      status: "QUARANTINED",
      sortOrder: count,
      mimeType: input.mimeType,
    },
  });
  const uploadUrl = await storage().uploadUrl(key, input.mimeType, UPLOAD_URL_TTL);
  return { photoId: photo.id, uploadUrl, headers: { "Content-Type": input.mimeType } };
}

/**
 * Step 2: validate the uploaded bytes by decoding them, strip metadata by re-encoding, move to a
 * fresh random key and delete the quarantined original. The photo is withheld (PENDING_REVIEW)
 * until verification approves it.
 */
export async function finalizeUpload(userId: string, photoId: string) {
  const photo = await db.photo.findUnique({ where: { id: photoId } });
  if (!photo || photo.ownerId !== userId) throw new AppError("NOT_FOUND", "Photo not found");
  if (photo.status !== "QUARANTINED") throw new AppError("CONFLICT", "Photo already processed");
  const s = storage();
  const original = await s.get(photo.objectKey);
  if (!original) throw new AppError("VALIDATION", "Upload not received. Please try again.");
  let clean;
  try {
    clean = await sanitizeImage(original);
  } catch (err) {
    await s.delete(photo.objectKey);
    await db.photo.update({ where: { id: photo.id }, data: { status: "REJECTED" } });
    const code = err instanceof Error ? err.message : "";
    const msg =
      code === "IMAGE_DIMENSIONS"
        ? "That photo is too small. Use one at least 200×200 pixels."
        : code === "IMAGE_SIZE"
          ? "Photos must be 10 MB or smaller."
          : "We couldn't read that file. Use a JPEG, PNG or WebP photo.";
    throw new AppError("VALIDATION", msg);
  }
  const dup = await db.photo.findFirst({
    where: {
      ownerId: userId,
      contentHash: clean.hash,
      status: { in: ["PENDING_REVIEW", "APPROVED"] },
    },
  });
  if (dup) {
    await s.delete(photo.objectKey);
    await db.photo.update({ where: { id: photo.id }, data: { status: "REJECTED" } });
    throw new AppError("CONFLICT", "You've already added this photo");
  }
  const finalKey = newObjectKey("photos", ".webp");
  await s.put(finalKey, clean.bytes, clean.mimeType);
  await s.delete(photo.objectKey);
  return db.photo.update({
    where: { id: photo.id },
    data: {
      objectKey: finalKey,
      status: "PENDING_REVIEW",
      verificationState: "PENDING",
      contentHash: clean.hash,
      mimeType: clean.mimeType,
      width: clean.width,
      height: clean.height,
      sizeBytes: clean.bytes.byteLength,
    },
    select: { id: true, status: true, verificationState: true },
  });
}

export async function listOwnPhotos(userId: string) {
  const photos = await db.photo.findMany({
    where: { ownerId: userId, status: { in: ["PENDING_REVIEW", "APPROVED"] } },
    orderBy: { sortOrder: "asc" },
  });
  const s = storage();
  return Promise.all(
    photos.map(async (p) => ({
      id: p.id,
      url: await s.readUrl(p.objectKey, READ_URL_TTL),
      status: p.status,
      verificationState: p.verificationState,
      faceMatch: p.faceMatch,
      sortOrder: p.sortOrder,
    })),
  );
}

export async function deletePhoto(userId: string, photoId: string) {
  const photo = await db.photo.findUnique({ where: { id: photoId } });
  if (!photo || photo.ownerId !== userId || photo.status === "REMOVED")
    throw new AppError("NOT_FOUND", "Photo not found");
  const profile = await db.profile.findUnique({ where: { userId } });
  if (profile?.onboardingCompletedAt && photo.status === "APPROVED") {
    const approved = await db.photo.findMany({ where: { ownerId: userId, status: "APPROVED" } });
    const remaining = approved.filter((p) => p.id !== photoId);
    if (remaining.length < PHOTO_MIN)
      throw new AppError("VALIDATION", `Keep at least ${PHOTO_MIN} photos on your profile`);
    if (!remaining.some((p) => p.faceMatch))
      throw new AppError("VALIDATION", "Keep at least one verified solo photo");
  }
  await storage().delete(photo.objectKey);
  await db.photo.update({
    where: { id: photoId },
    data: { status: "REMOVED", objectKey: `removed/${photo.id}` },
  });
  await audit(db, {
    actorId: userId,
    action: "photo.deleted",
    targetType: "photo",
    targetId: photoId,
  });
}

export async function reorderPhotos(userId: string, raw: unknown) {
  const { ids } = z.object({ ids: z.array(z.string()).min(1).max(PHOTO_MAX) }).parse(raw);
  const owned = await db.photo.findMany({
    where: { ownerId: userId, id: { in: ids } },
    select: { id: true },
  });
  if (owned.length !== ids.length)
    throw new AppError("FORBIDDEN", "You can only reorder your own photos");
  await db.$transaction(
    ids.map((id, i) => db.photo.update({ where: { id }, data: { sortOrder: i } })),
  );
}

async function cleanupStaleQuarantine(userId: string) {
  const stale = await db.photo.findMany({
    where: {
      ownerId: userId,
      status: "QUARANTINED",
      createdAt: { lt: new Date(Date.now() - 3600_000) },
    },
  });
  for (const p of stale) {
    await storage()
      .delete(p.objectKey)
      .catch(() => {});
    await db.photo.update({ where: { id: p.id }, data: { status: "REMOVED" } });
  }
}
