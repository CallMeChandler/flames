import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  discover,
  incomingLikes,
  pass,
  respondToLike,
  sendLike,
  undoPass,
} from "@/lib/services/spark";
import { unmatch } from "@/lib/services/matches";
import { member, resetDb } from "./helpers";

beforeEach(resetDb);

describe("Likes and matches", () => {
  it("like → accept creates one match and one conversation", async () => {
    const a = await member();
    const b = await member();
    const r = await sendLike(a.id, {
      recipientId: b.id,
      targetPromptAnswerId: b.promptAnswerId,
      comment: "Great answer",
    });
    const inc = await incomingLikes(b.id);
    expect(inc).toHaveLength(1);
    expect(inc[0]!.comment).toBe("Great answer");
    await respondToLike(b.id, (r as { likeId: string }).likeId, "accept");
    expect(await db.match.count()).toBe(1);
    expect(await db.conversation.count({ where: { kind: "DATING" } })).toBe(1);
  });

  it("going back a page only undoes your own pass, in that mode", async () => {
    const a = await member();
    const b = await member();
    const sees = async (viewer: string, id: string) =>
      (await discover(viewer, "SPARK")).items.some((p) => p.userId === id);
    await pass(a.id, { targetId: b.id, mode: "SPARK" });
    await pass(b.id, { targetId: a.id, mode: "SPARK" });
    expect(await sees(a.id, b.id)).toBe(false);
    await undoPass(a.id, { targetId: b.id, mode: "CIRCLE" }).catch(() => {});
    expect(await sees(a.id, b.id)).toBe(false);
    await undoPass(a.id, { targetId: b.id, mode: "SPARK" });
    expect(await db.pass.count({ where: { actorId: a.id } })).toBe(0);
    expect(await db.pass.count({ where: { actorId: b.id } })).toBe(1);
  });

  it("concurrent mutual likes and accepts create exactly one match", async () => {
    const a = await member();
    const b = await member();
    const first = await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId });
    await Promise.allSettled([
      respondToLike(b.id, (first as { likeId: string }).likeId, "accept"),
      sendLike(b.id, { recipientId: a.id, targetPhotoId: a.photoId }),
      respondToLike(b.id, (first as { likeId: string }).likeId, "accept"),
    ]);
    expect(await db.match.count()).toBe(1);
    expect(await db.conversation.count()).toBe(1);
  });

  it("rejects likes targeting someone else's photo and duplicate pending likes", async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await expect(
      sendLike(a.id, { recipientId: b.id, targetPhotoId: c.photoId }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(sendLike(a.id, { recipientId: b.id })).rejects.toBeTruthy();
    await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId });
    await expect(
      sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId }),
    ).rejects.toBeTruthy();
  });

  it("only the recipient can respond; dismiss is private", async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    const r = (await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId })) as {
      likeId: string;
    };
    await expect(respondToLike(c.id, r.likeId, "accept")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(respondToLike(a.id, r.likeId, "accept")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await respondToLike(b.id, r.likeId, "dismiss");
    expect(await db.notification.count({ where: { userId: a.id } })).toBe(0);
  });

  it("unmatch revokes chat access for both people", async () => {
    const a = await member();
    const b = await member();
    const r = (await sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId })) as {
      likeId: string;
    };
    const { matchId } = (await respondToLike(b.id, r.likeId, "accept")) as { matchId: string };
    await unmatch(a.id, matchId);
    const active = await db.conversationMember.count({ where: { status: "ACTIVE" } });
    expect(active).toBe(0);
  });
});
