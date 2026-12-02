import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { respondToLike, sendLike } from "@/lib/services/spark";
import { sendMessage } from "@/lib/services/chat";
import { unmatch } from "@/lib/services/matches";
import { runRetention } from "@/lib/services/retention";
import { member, resetDb } from "./helpers";

const KEYS = ["RETENTION_CLOSED_CHAT_DAYS", "RETENTION_NOTIFICATIONS_DAYS"];
beforeEach(resetDb);
afterEach(() => {
  for (const k of KEYS) delete process.env[k];
  resetEnvCache();
});

describe("Retention", () => {
  it("deletes nothing unless a period is configured", async () => {
    const a = await member();
    await db.notification.create({
      data: { userId: a.id, type: "NEW_LIKE", createdAt: new Date(Date.now() - 400 * 86400_000) },
    });
    const out = await runRetention();
    expect(out.notifications).toBeUndefined();
    expect(await db.notification.count()).toBe(1);
  });

  it("purges closed chats and old notifications once configured, leaving live chats alone", async () => {
    process.env.RETENTION_CLOSED_CHAT_DAYS = "30";
    process.env.RETENTION_NOTIFICATIONS_DAYS = "90";
    resetEnvCache();
    const a = await member();
    const b = await member();
    const c = await member();
    const like = (await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId })) as {
      likeId: string;
    };
    const { matchId } = (await respondToLike(b.id, like.likeId, "accept")) as { matchId: string };
    const closed = await db.conversation.findUniqueOrThrow({ where: { matchId } });
    await sendMessage(a.id, closed.id, { clientMessageId: "ret-closed-1", body: "old" });
    const like2 = (await sendLike(a.id, { recipientId: c.id, targetPhotoId: c.photoId })) as {
      likeId: string;
    };
    const { matchId: live } = (await respondToLike(c.id, like2.likeId, "accept")) as {
      matchId: string;
    };
    const liveConvo = await db.conversation.findUniqueOrThrow({ where: { matchId: live } });
    await sendMessage(a.id, liveConvo.id, { clientMessageId: "ret-live-01", body: "keep" });
    await unmatch(a.id, matchId);
    await db.conversation.update({
      where: { id: closed.id },
      data: { archivedAt: new Date(Date.now() - 31 * 86400_000) },
    });
    await db.notification.updateMany({
      data: { createdAt: new Date(Date.now() - 100 * 86400_000) },
    });
    const out = await runRetention();
    expect(out.closedChatMessages).toBe(1);
    expect(await db.message.count({ where: { conversationId: closed.id } })).toBe(0);
    expect(await db.message.count({ where: { conversationId: liveConvo.id } })).toBe(1);
    expect(await db.notification.count()).toBe(0);
    expect(await db.auditLog.count({ where: { action: "retention.run" } })).toBe(1);
  });
});
