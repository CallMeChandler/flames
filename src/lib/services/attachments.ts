import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { audit } from "@/lib/audit";
import { assertMember } from "@/lib/authorization/actor";
import { newObjectKey, storage, UPLOAD_URL_TTL } from "@/lib/storage";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES, sanitizeImage } from "@/lib/storage/image";
import { imageModeration } from "@/lib/moderation/image";
import { assertCanWrite, requireConversationMember } from "./chat";

/**
 * Chat images. Pipeline: intent (quarantine key + short-lived upload URL) → client PUT →
 * finalize (decode-validate, strip metadata by re-encoding, automated scan) → send. An image is
 * bound to one conversation and one uploader, is never readable before it scans CLEAN, and can
 * be attached to exactly one message. Members only ever see it through short-lived signed URLs
 * minted after a membership check.
 */
function assertEnabled() {
  if (!env().FEATURE_CHAT_IMAGES)
    throw new AppError("FORBIDDEN", "Photos in chat aren't available yet");
}

export const attachmentIntentSchema = z.object({
  mimeType: z.enum(ALLOWED_IMAGE_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES, "Photos must be 10 MB or smaller"),
});

export async function createAttachmentIntent(userId: string, conversationId: string, raw: unknown) {
  assertEnabled();
  const input = attachmentIntentSchema.parse(raw);
  await assertMember(userId);
  await rateLimit(`attach:${userId}`, 30, 3600);
  await db.$transaction(async (tx) => {
    const m = await requireConversationMember(userId, conversationId, tx);
    await assertCanWrite(tx, userId, m.conversation);
  });
  const pending = await db.attachment.count({
    where: { uploaderId: userId, scanStatus: "PENDING" },
  });
  if (pending >= 5) throw new AppError("LIMIT_REACHED", "Finish sending your other photos first");
  const key = newObjectKey("quarantine");
  const a = await db.attachment.create({
    data: {
      conversationId,
      uploaderId: userId,
      objectKey: key,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
    },
  });
  return {
    attachmentId: a.id,
    uploadUrl: await storage().uploadUrl(key, input.mimeType, UPLOAD_URL_TTL),
    headers: { "Content-Type": input.mimeType },
  };
}

const REJECTED_MESSAGE = "This photo can't be sent. It may go against the community guidelines.";

export async function finalizeAttachment(
  userId: string,
  conversationId: string,
  attachmentId: string,
) {
  assertEnabled();
  await requireConversationMember(userId, conversationId);
  const a = await db.attachment.findUnique({ where: { id: attachmentId } });
  if (!a || a.uploaderId !== userId || a.conversationId !== conversationId)
    throw new AppError("NOT_FOUND", "Photo not found");
  if (a.scanStatus !== "PENDING" || !a.objectKey.startsWith("quarantine/"))
    throw new AppError("CONFLICT", "Photo already processed");
  const s = storage();
  const original = await s.get(a.objectKey);
  if (!original) throw new AppError("VALIDATION", "Upload not received. Please try again.");

  const reject = async (reasons: string[], message: string) => {
    await s.delete(a.objectKey).catch(() => {});
    await db.attachment.update({
      where: { id: a.id },
      data: { scanStatus: "REJECTED", objectKey: `rejected/${a.id}` },
    });
    await audit(db, {
      actorId: userId,
      action: "attachment.rejected",
      targetType: "attachment",
      targetId: a.id,
      metadata: { reasons },
    });
    throw new AppError("VALIDATION", message);
  };

  let clean;
  try {
    clean = await sanitizeImage(original);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    return reject(
      [code || "DECODE"],
      code === "IMAGE_DIMENSIONS"
        ? "That photo is too small. Use one at least 200×200 pixels."
        : "We couldn't read that file. Use a JPEG, PNG or WebP photo.",
    );
  }
  let verdict;
  try {
    verdict = await imageModeration().scan(clean.bytes);
  } catch {
    // Fail closed: if the scanner is unavailable the image is not delivered.
    return reject(
      ["SCANNER_UNAVAILABLE"],
      "We couldn't check this photo right now. Try again later.",
    );
  }
  if (verdict.verdict !== "CLEAN") return reject(verdict.reasons, REJECTED_MESSAGE);

  const finalKey = newObjectKey("attachments", ".webp");
  await s.put(finalKey, clean.bytes, clean.mimeType);
  await s.delete(a.objectKey).catch(() => {});
  await db.attachment.update({
    where: { id: a.id },
    data: {
      objectKey: finalKey,
      mimeType: clean.mimeType,
      sizeBytes: clean.bytes.byteLength,
      width: clean.width,
      height: clean.height,
      scanStatus: "CLEAN",
    },
  });
  return { attachmentId: a.id, status: "CLEAN" as const };
}

/** Maintenance: abandoned uploads (never finalized, or scanned but never sent) are deleted. */
export async function cleanupAbandonedAttachments() {
  const stale = await db.attachment.findMany({
    where: {
      messageId: null,
      OR: [
        { scanStatus: "PENDING", createdAt: { lt: new Date(Date.now() - 3600_000) } },
        { scanStatus: "CLEAN", createdAt: { lt: new Date(Date.now() - 24 * 3600_000) } },
        { scanStatus: "REJECTED" },
      ],
    },
    select: { id: true, objectKey: true },
    take: 500,
  });
  for (const a of stale)
    if (a.objectKey.startsWith("quarantine/") || a.objectKey.startsWith("attachments/"))
      await storage()
        .delete(a.objectKey)
        .catch(() => {});
  if (stale.length)
    await db.attachment.deleteMany({ where: { id: { in: stale.map((a) => a.id) } } });
  return stale.length;
}
