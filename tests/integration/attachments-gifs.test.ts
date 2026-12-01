import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { storage } from "@/lib/storage";
import { respondToLike, sendLike } from "@/lib/services/spark";
import {
  deleteOwnMessage,
  listConversations,
  listMessages,
  sendMessage,
} from "@/lib/services/chat";
import {
  cleanupAbandonedAttachments,
  createAttachmentIntent,
  finalizeAttachment,
} from "@/lib/services/attachments";
import { blockUser, createReport } from "@/lib/services/safety";
import { reportQueue } from "@/lib/services/admin";
import { deleteAccount } from "@/lib/services/account";
import { member, resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
  process.env.FEATURE_CHAT_IMAGES = "true";
  process.env.FEATURE_GIFS = "true";
  resetEnvCache();
});

async function matched() {
  const a = await member();
  const b = await member();
  const r = (await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId })) as {
    likeId: string;
  };
  const { matchId } = (await respondToLike(b.id, r.likeId, "accept")) as { matchId: string };
  const convo = await db.conversation.findUniqueOrThrow({ where: { matchId } });
  return { a, b, convoId: convo.id };
}

/** Simulates the client's PUT to the presigned URL. Width ending in 7 → mock scanner rejects. */
async function upload(userId: string, convoId: string, width = 640, withExif = true) {
  const img = sharp({ create: { width, height: 480, channels: 3, background: "#4c7be2" } });
  const bytes = await (
    withExif ? img.jpeg().withExif({ IFD0: { Copyright: "EXIF-MARKER-123" } }) : img.jpeg()
  ).toBuffer();
  const intent = await createAttachmentIntent(userId, convoId, {
    mimeType: "image/jpeg",
    sizeBytes: bytes.byteLength,
  });
  const a = await db.attachment.findUniqueOrThrow({ where: { id: intent.attachmentId } });
  await storage().put(a.objectKey, bytes, "image/jpeg");
  return intent.attachmentId;
}

describe("Chat images", () => {
  it("strips metadata, scans, and delivers a clean image only to conversation members", async () => {
    const { a, b, convoId } = await matched();
    const outsider = await member();
    const id = await upload(a.id, convoId);
    // Nothing is readable before finalize: the message can't reference a PENDING upload.
    await expect(
      sendMessage(a.id, convoId, { clientMessageId: "c-img-early", attachmentId: id }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await finalizeAttachment(a.id, convoId, id);
    const stored = await db.attachment.findUniqueOrThrow({ where: { id } });
    expect(stored.scanStatus).toBe("CLEAN");
    expect(stored.objectKey.startsWith("attachments/")).toBe(true);
    const bytes = (await storage().get(stored.objectKey))!;
    expect(bytes.includes(Buffer.from("EXIF-MARKER-123"))).toBe(false);
    expect((await sharp(bytes).metadata()).exif).toBeUndefined();

    await sendMessage(a.id, convoId, { clientMessageId: "c-img-00001", attachmentId: id });
    const seen = await listMessages(b.id, convoId);
    expect(seen.items[0]!.type).toBe("IMAGE");
    expect(seen.items[0]!.attachments).toHaveLength(1);
    expect(seen.items[0]!.attachments[0]!.url).toContain("sig=");
    await expect(listMessages(outsider.id, convoId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await listConversations(b.id))[0]!.lastMessage?.body).toBe("📷 Photo");
  });

  it("only the uploader can finalize or send an upload, and only in its own conversation, once", async () => {
    const { a, b, convoId } = await matched();
    const other = await matched();
    const id = await upload(a.id, convoId);
    await expect(finalizeAttachment(b.id, convoId, id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await finalizeAttachment(a.id, convoId, id);
    await expect(
      sendMessage(b.id, convoId, { clientMessageId: "c-steal-001", attachmentId: id }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    // a isn't a member of the other conversation at all.
    await expect(
      sendMessage(a.id, other.convoId, { clientMessageId: "c-cross-01", attachmentId: id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await sendMessage(a.id, convoId, { clientMessageId: "c-first-01", attachmentId: id });
    await expect(
      sendMessage(a.id, convoId, { clientMessageId: "c-second-1", attachmentId: id }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.message.count({ where: { conversationId: convoId, type: "IMAGE" } })).toBe(1);
  });

  it("rejected images are deleted, never delivered, and audited", async () => {
    const { a, convoId } = await matched();
    const id = await upload(a.id, convoId, 647);
    const before = await db.attachment.findUniqueOrThrow({ where: { id } });
    await expect(finalizeAttachment(a.id, convoId, id)).rejects.toMatchObject({
      code: "VALIDATION",
    });
    const after = await db.attachment.findUniqueOrThrow({ where: { id } });
    expect(after.scanStatus).toBe("REJECTED");
    expect(await storage().get(before.objectKey)).toBeNull();
    await expect(
      sendMessage(a.id, convoId, { clientMessageId: "c-rej-0001", attachmentId: id }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.auditLog.count({ where: { action: "attachment.rejected" } })).toBe(1);
  });

  it("blocked people can't upload into a 1:1 chat, and the feature flag fails closed", async () => {
    const { a, b, convoId } = await matched();
    await blockUser(b.id, { targetId: a.id });
    await expect(
      createAttachmentIntent(a.id, convoId, { mimeType: "image/jpeg", sizeBytes: 1000 }),
    ).rejects.toBeTruthy();
    const c = await matched();
    process.env.FEATURE_CHAT_IMAGES = "false";
    resetEnvCache();
    await expect(
      createAttachmentIntent(c.a.id, c.convoId, { mimeType: "image/jpeg", sizeBytes: 1000 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("deleting a message deletes the image object; cleanup removes abandoned uploads", async () => {
    const { a, convoId } = await matched();
    const id = await upload(a.id, convoId);
    await finalizeAttachment(a.id, convoId, id);
    const { objectKey } = await db.attachment.findUniqueOrThrow({ where: { id } });
    const msg = await sendMessage(a.id, convoId, {
      clientMessageId: "c-del-0001",
      attachmentId: id,
    });
    await deleteOwnMessage(a.id, convoId, msg.id);
    expect(await storage().get(objectKey)).toBeNull();
    expect(await db.attachment.count({ where: { id } })).toBe(0);

    const stale = await upload(a.id, convoId);
    await db.attachment.update({
      where: { id: stale },
      data: { createdAt: new Date(Date.now() - 2 * 3600_000) },
    });
    expect(await cleanupAbandonedAttachments()).toBeGreaterThanOrEqual(1);
    expect(await db.attachment.count({ where: { id: stale } })).toBe(0);
  });

  it("moderators see an image only when it was selected as evidence; deletion removes shared images", async () => {
    const { a, b, convoId } = await matched();
    const mod = await member();
    await db.staffRole.create({ data: { userId: mod.id, role: "MODERATOR" } });
    const id = await upload(b.id, convoId);
    await finalizeAttachment(b.id, convoId, id);
    const m = await sendMessage(b.id, convoId, { clientMessageId: "c-evi-0001", attachmentId: id });
    await createReport(a.id, {
      targetType: "USER",
      targetId: b.id,
      reason: "HARASSMENT",
      evidenceMessageIds: [m.id],
    });
    await createReport(a.id, { targetType: "USER", targetId: b.id, reason: "SPAM" });
    const q = await reportQueue(mod.id);
    const withEvidence = q.find((r) => r.reason === "HARASSMENT")!;
    const without = q.find((r) => r.reason === "SPAM")!;
    expect(withEvidence.evidence[0]!.mediaUrl).toContain("sig=");
    expect(JSON.stringify(without)).not.toContain("sig=");

    const { objectKey } = await db.attachment.findUniqueOrThrow({ where: { id } });
    await deleteAccount(a.id, "DELETE");
    // The 1:1 conversation is removed with a's account, including b's image in it.
    expect(await storage().get(objectKey)).toBeNull();
  });
});

describe("GIFs", () => {
  it("sends a known GIF id, rejects unknown ones, and never stores a third-party URL", async () => {
    const { a, b, convoId } = await matched();
    await sendMessage(a.id, convoId, { clientMessageId: "c-gif-0001", gifId: "demo-wave" });
    const seen = await listMessages(b.id, convoId);
    expect(seen.items[0]!.type).toBe("GIF");
    expect(seen.items[0]!.gif?.url).toBe("/api/gifs/demo-wave?size=full");
    await expect(
      sendMessage(a.id, convoId, { clientMessageId: "c-gif-0002", gifId: "not-a-real-gif" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      sendMessage(a.id, convoId, {
        clientMessageId: "c-gif-0003",
        gifId: "https://evil.example/x.gif",
      }),
    ).rejects.toBeTruthy();
    process.env.FEATURE_GIFS = "false";
    resetEnvCache();
    await expect(
      sendMessage(a.id, convoId, { clientMessageId: "c-gif-0004", gifId: "demo-wave" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
