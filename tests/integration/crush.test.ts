import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addCrush, listCrushes, removeCrush, respondToLike, sendLike } from "@/lib/services/spark";
import { blockUser } from "@/lib/services/safety";
import { pendingReveals } from "@/lib/services/matches";
import { member, resetDb } from "./helpers";

beforeEach(resetDb);

describe("Crush", () => {
  it("returns an identical response whether or not the target has a crush (until mutual)", async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await addCrush(c.id, { targetId: a.id }); // C secretly likes A
    const toB = await addCrush(a.id, { targetId: b.id });
    expect(toB).toEqual({ status: "added" });
    // B never sees anything about A's crush.
    const bList = await listCrushes(b.id);
    expect(bList.items).toHaveLength(0);
    const bNotifications = await db.notification.findMany({ where: { userId: b.id } });
    expect(bNotifications).toHaveLength(0);
    const outbox = await db.outboxEvent.findMany();
    expect(JSON.stringify(outbox)).not.toContain(b.id);
    // A's list contains only A's outbound crush.
    const aList = await listCrushes(a.id);
    expect(aList.items.map((i) => i.profile.userId)).toEqual([b.id]);
  });

  it("enforces the active limit under concurrent requests", async () => {
    const actor = await member();
    const targets = await Promise.all(Array.from({ length: 10 }, () => member()));
    const results = await Promise.allSettled(
      targets.map((t) => addCrush(actor.id, { targetId: t.id })),
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    expect(ok).toBe(5);
    expect(await db.crush.count({ where: { actorId: actor.id, status: "ACTIVE" } })).toBe(5);
    const rejected = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(rejected.every((r) => (r.reason as { code?: string }).code === "LIMIT_REACHED")).toBe(
      true,
    );
  });

  it("creates exactly one match and conversation when both add each other concurrently", async () => {
    for (let round = 0; round < 5; round++) {
      const a = await member();
      const b = await member();
      const [ra, rb] = await Promise.all([
        addCrush(a.id, { targetId: b.id }),
        addCrush(b.id, { targetId: a.id }),
      ]);
      expect([ra.status, rb.status]).toContain("matched");
      const matches = await db.match.findMany({
        where: { OR: [{ userLowId: a.id }, { userHighId: a.id }] },
      });
      expect(matches).toHaveLength(1);
      expect(matches[0]!.source).toBe("CRUSH");
      expect(await db.conversation.count({ where: { matchId: matches[0]!.id } })).toBe(1);
      expect(
        await db.crush.count({
          where: { status: "CONSUMED", OR: [{ actorId: a.id }, { actorId: b.id }] },
        }),
      ).toBe(2);
    }
  });

  it("repeated adds are idempotent and don't consume extra slots", async () => {
    const a = await member();
    const b = await member();
    await Promise.all([1, 2, 3].map(() => addCrush(a.id, { targetId: b.id })));
    expect(await db.crush.count({ where: { actorId: a.id, status: "ACTIVE" } })).toBe(1);
  });

  it("blocking invalidates pending selections and prevents reveal", async () => {
    const a = await member();
    const b = await member();
    await addCrush(a.id, { targetId: b.id });
    await blockUser(b.id, { targetId: a.id });
    expect((await db.crush.findFirst({ where: { actorId: a.id } }))!.status).toBe("INVALIDATED");
    await expect(addCrush(b.id, { targetId: a.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.match.count()).toBe(0);
  });

  it("a regular like never reciprocates or reveals a crush", async () => {
    const a = await member();
    const b = await member();
    await addCrush(a.id, { targetId: b.id });
    const like = await sendLike(b.id, { recipientId: a.id, targetPhotoId: a.photoId });
    expect(like.status).toBe("sent");
    expect(await db.match.count()).toBe(0);
    // A accepts B's like: a LIKE match. The crush is consumed silently — no crush reveal source.
    await respondToLike(a.id, (like as { likeId: string }).likeId, "accept");
    const m = await db.match.findFirstOrThrow();
    expect(m.source).toBe("LIKE");
    const reveals = await pendingReveals(b.id);
    expect(reveals.every((r) => r.source === "LIKE")).toBe(true);
    expect((await db.crush.findFirst({ where: { actorId: a.id } }))!.status).toBe("CONSUMED");
  });

  it("only eligible, visible dating users can be added", async () => {
    const a = await member();
    const unverified = await member({ photo: "PENDING" });
    const circleOnly = await member({ modes: ["CIRCLE"] });
    const paused = await member({ status: "PAUSED" });
    for (const t of [unverified, circleOnly, paused])
      await expect(addCrush(a.id, { targetId: t.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(addCrush(a.id, { targetId: a.id })).rejects.toBeTruthy();
  });

  it("can only remove your own crush", async () => {
    const a = await member();
    const b = await member();
    const c = await member();
    await addCrush(a.id, { targetId: b.id });
    const crush = await db.crush.findFirstOrThrow({ where: { actorId: a.id } });
    await expect(removeCrush(c.id, crush.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await removeCrush(a.id, crush.id);
    expect((await db.crush.findUniqueOrThrow({ where: { id: crush.id } })).status).toBe("REMOVED");
  });
});
