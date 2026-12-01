import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { respondToLike, sendLike } from "@/lib/services/spark";
import { listMessages, sendMessage, toggleReaction } from "@/lib/services/chat";
import { blockUser } from "@/lib/services/safety";
import { devBus } from "@/lib/realtime";
import { userChannel } from "@/lib/realtime/events";
import { flush, member, resetDb } from "./helpers";

beforeEach(resetDb);

async function matched() {
  const a = await member();
  const b = await member();
  const r = (await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId })) as {
    likeId: string;
  };
  const { matchId } = (await respondToLike(b.id, r.likeId, "accept")) as { matchId: string };
  const convo = await db.conversation.findUniqueOrThrow({ where: { matchId } });
  return { a, b, convoId: convo.id, matchId };
}

describe("Chat", () => {
  it("non-members cannot read or write", async () => {
    const { convoId } = await matched();
    const outsider = await member();
    await expect(listMessages(outsider.id, convoId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      sendMessage(outsider.id, convoId, { clientMessageId: "abcdefgh1", body: "hi" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("duplicate client message ids are idempotent, including concurrent retries", async () => {
    const { a, convoId } = await matched();
    const results = await Promise.all(
      [1, 2, 3].map(() =>
        sendMessage(a.id, convoId, { clientMessageId: "client-123456", body: "hello" }),
      ),
    );
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(await db.message.count({ where: { conversationId: convoId } })).toBe(1);
  });

  it("reconnect catch-up returns messages after the last seen id", async () => {
    const { a, b, convoId } = await matched();
    const m1 = await sendMessage(a.id, convoId, { clientMessageId: "c-00000001", body: "one" });
    await sendMessage(b.id, convoId, { clientMessageId: "c-00000002", body: "two" });
    await sendMessage(a.id, convoId, { clientMessageId: "c-00000003", body: "three" });
    const missed = await listMessages(b.id, convoId, null, m1.id);
    expect(missed.items.map((m) => m.body)).toEqual(["two", "three"]);
  });

  it("blocked users cannot DM and lose the conversation", async () => {
    const { a, b, convoId } = await matched();
    await blockUser(a.id, { targetId: b.id });
    await expect(
      sendMessage(b.id, convoId, { clientMessageId: "c-blocked1", body: "hey" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(listMessages(b.id, convoId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("realtime events and notifications carry ids only — no message text", async () => {
    const { a, b, convoId } = await matched();
    const received: unknown[] = [];
    devBus().on(userChannel(b.id), (e) => received.push(e));
    await sendMessage(a.id, convoId, { clientMessageId: "c-secret01", body: "my secret plans" });
    await flush();
    const outbox = await db.outboxEvent.findMany();
    const notes = await db.notification.findMany({ where: { userId: b.id } });
    expect(JSON.stringify({ outbox, notes, received })).not.toContain("secret");
    expect(received.some((e) => (e as { type: string }).type === "message.created")).toBe(true);
  });

  it("reactions are restricted to members and an emoji allowlist", async () => {
    const { a, b, convoId } = await matched();
    const m = await sendMessage(a.id, convoId, { clientMessageId: "c-react001", body: "react" });
    expect((await toggleReaction(b.id, convoId, { messageId: m.id, emoji: "❤️" })).reacted).toBe(
      true,
    );
    expect((await toggleReaction(b.id, convoId, { messageId: m.id, emoji: "❤️" })).reacted).toBe(
      false,
    );
    await expect(
      toggleReaction(b.id, convoId, { messageId: m.id, emoji: "💩" }),
    ).rejects.toBeTruthy();
  });

  it("muted members get no notifications", async () => {
    const { a, b, convoId } = await matched();
    await db.conversationMember.update({
      where: { conversationId_userId: { conversationId: convoId, userId: b.id } },
      data: { mutedUntil: new Date(Date.now() + 3600_000) },
    });
    const before = await db.notification.count({ where: { userId: b.id, type: "NEW_MESSAGE" } });
    await sendMessage(a.id, convoId, { clientMessageId: "c-muted001", body: "psst" });
    expect(await db.notification.count({ where: { userId: b.id, type: "NEW_MESSAGE" } })).toBe(
      before,
    );
  });
});
