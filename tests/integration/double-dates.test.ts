import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { respondToLike, sendLike } from "@/lib/services/spark";
import { respondFriendRequest, sendFriendRequest, removeFriend } from "@/lib/services/circle";
import { unmatch } from "@/lib/services/matches";
import { blockUser } from "@/lib/services/safety";
import { listMessages, requireConversationMember, sendMessage } from "@/lib/services/chat";
import {
  cancelDoubleDate,
  createDoubleDate,
  expireDoubleDates,
  listDoubleDates,
  respondToDoubleDate,
} from "@/lib/services/double-dates";
import { member, resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
  process.env.FEATURE_DOUBLE_DATES = "true";
  resetEnvCache();
});

async function match(a: string, b: string, bPhoto: string) {
  const r = (await sendLike(a, { recipientId: b, targetPhotoId: bPhoto })) as { likeId: string };
  const { matchId } = (await respondToLike(b, r.likeId, "accept")) as { matchId: string };
  return matchId;
}
async function befriend(a: string, b: string) {
  await sendFriendRequest(a, { recipientId: b });
  const req = await db.friendRequest.findFirstOrThrow({ where: { senderId: a, recipientId: b } });
  await respondFriendRequest(b, req.id, "accept");
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return (await db.friendship.findFirstOrThrow({ where: { userLowId: lo, userHighId: hi } })).id;
}

/** A (organizer) ↔ B match; C (friend of A) ↔ D match. */
async function cast() {
  const A = await member({ name: "Asha", gender: "WOMAN", seeking: ["MAN"] });
  const B = await member({ name: "Bilal", gender: "MAN", seeking: ["WOMAN"] });
  const C = await member({ name: "Chitra", gender: "WOMAN", seeking: ["MAN"] });
  const D = await member({ name: "Dev", gender: "MAN", seeking: ["WOMAN"] });
  const abMatch = await match(A.id, B.id, B.photoId);
  const cdMatch = await match(C.id, D.id, D.photoId);
  const friendship = await befriend(A.id, C.id);
  return { A, B, C, D, abMatch, cdMatch, friendship };
}

function names(items: Awaited<ReturnType<typeof listDoubleDates>>) {
  return JSON.stringify(items);
}

describe("Double dates", () => {
  it("needs all four yeses; partners can't see the other pair until then", async () => {
    const { A, B, C, D, abMatch, cdMatch, friendship } = await cast();
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });

    // B isn't involved until the friend says yes.
    expect(await listDoubleDates(B.id)).toHaveLength(0);
    // C sees A, but not A's date.
    const cView = names(await listDoubleDates(C.id));
    expect(cView).toContain("Asha");
    expect(cView).not.toContain("Bilal");

    await respondToDoubleDate(C.id, id, { accept: true, matchId: cdMatch });
    const bView = names(await listDoubleDates(B.id));
    expect(bView).toContain("Asha");
    expect(bView).not.toContain("Chitra");
    expect(bView).not.toContain("Dev");
    const dView = names(await listDoubleDates(D.id));
    expect(dView).toContain("Chitra");
    expect(dView).not.toContain("Asha");
    expect(dView).not.toContain("Bilal");

    const r1 = await respondToDoubleDate(B.id, id, { accept: true });
    expect(r1).toMatchObject({ confirmed: false });
    expect(await db.conversation.count({ where: { doubleDateId: id } })).toBe(0);
    const r2 = (await respondToDoubleDate(D.id, id, { accept: true })) as {
      confirmed: boolean;
      conversationId: string;
    };
    expect(r2.confirmed).toBe(true);
    // Now everyone sees everyone, and all four are in the chat.
    const after = names(await listDoubleDates(D.id));
    for (const n of ["Asha", "Bilal", "Chitra", "Dev"]) expect(after).toContain(n);
    for (const u of [A, B, C, D]) await requireConversationMember(u.id, r2.conversationId);
    await sendMessage(B.id, r2.conversationId, { clientMessageId: "dd-hello-1", body: "hi all" });
    expect((await listMessages(D.id, r2.conversationId)).items.at(-1)!.body).toBe("hi all");
  });

  it("a decline closes it for everyone without saying who declined", async () => {
    const { A, B, C, D, abMatch, cdMatch, friendship } = await cast();
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
    await respondToDoubleDate(C.id, id, { accept: true, matchId: cdMatch });
    await respondToDoubleDate(D.id, id, { accept: false });
    const aView = (await listDoubleDates(A.id))[0]!;
    expect(aView.status).toBe("DECLINED");
    expect(JSON.stringify(aView)).not.toContain('"DECLINED","person"');
    expect(aView.seats.every((s) => s.response !== "DECLINED")).toBe(true);
    await expect(respondToDoubleDate(B.id, id, { accept: true })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("concurrent final acceptances create exactly one group chat", async () => {
    const { A, B, C, D, abMatch, cdMatch, friendship } = await cast();
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
    await respondToDoubleDate(C.id, id, { accept: true, matchId: cdMatch });
    await Promise.all([
      respondToDoubleDate(B.id, id, { accept: true }),
      respondToDoubleDate(D.id, id, { accept: true }),
    ]);
    expect(await db.conversation.count({ where: { doubleDateId: id } })).toBe(1);
    expect((await db.doubleDate.findUniqueOrThrow({ where: { id } })).status).toBe("CONFIRMED");
  });

  it("only participants can act, and people can't answer for someone else's seat", async () => {
    const { A, B, C, abMatch, cdMatch, friendship } = await cast();
    const outsider = await member();
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
    await expect(listDoubleDates(outsider.id)).resolves.toHaveLength(0);
    await expect(respondToDoubleDate(outsider.id, id, { accept: true })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(cancelDoubleDate(outsider.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    // B can't answer before the friend has, and the friend can't bring someone else's match.
    await expect(respondToDoubleDate(B.id, id, { accept: true })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      respondToDoubleDate(C.id, id, { accept: true, matchId: abMatch }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    // Organizer can't use a match or friendship that isn't theirs.
    await expect(
      createDoubleDate(outsider.id, { matchId: abMatch, friendshipId: friendship }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(cdMatch).toBeTruthy();
  });

  it("unmatch, unfriend or a block among the four cancels it and closes the chat", async () => {
    for (const breaker of ["unmatch", "unfriend", "block"] as const) {
      await resetDb();
      const { A, B, C, D, abMatch, cdMatch, friendship } = await cast();
      const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
      await respondToDoubleDate(C.id, id, { accept: true, matchId: cdMatch });
      await respondToDoubleDate(B.id, id, { accept: true });
      const { conversationId } = (await respondToDoubleDate(D.id, id, { accept: true })) as {
        conversationId: string;
      };
      if (breaker === "unmatch") await unmatch(D.id, cdMatch);
      if (breaker === "unfriend") await removeFriend(A.id, friendship);
      if (breaker === "block") await blockUser(B.id, { targetId: D.id });
      expect((await db.doubleDate.findUniqueOrThrow({ where: { id } })).status).toBe("CANCELLED");
      await expect(requireConversationMember(A.id, conversationId)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    }
  });

  it("refuses when two of the people have blocked each other, without saying who", async () => {
    const { A, B, C, D, abMatch, cdMatch, friendship } = await cast();
    await blockUser(D.id, { targetId: B.id });
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
    const err = await respondToDoubleDate(C.id, id, { accept: true, matchId: cdMatch }).catch(
      (e: Error) => e,
    );
    expect(err).toMatchObject({ code: "FORBIDDEN" });
    expect((err as Error).message).not.toMatch(/block|Bilal|Dev/i);
  });

  it("expires unanswered invitations and is off when the flag is off", async () => {
    const { A, abMatch, friendship } = await cast();
    const { id } = await createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship });
    await db.doubleDate.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await expireDoubleDates()).toBe(1);
    expect((await db.doubleDate.findUniqueOrThrow({ where: { id } })).status).toBe("EXPIRED");
    process.env.FEATURE_DOUBLE_DATES = "false";
    resetEnvCache();
    await expect(
      createDoubleDate(A.id, { matchId: abMatch, friendshipId: friendship }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
