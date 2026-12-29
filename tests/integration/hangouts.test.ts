import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  cancelHangout,
  createHangout,
  createQuickHangout,
  decideRequest,
  feed,
  getHangout,
  joinHangout,
  removeParticipant,
} from "@/lib/services/hangouts";
import { requireConversationMember } from "@/lib/services/chat";
import { blockUser } from "@/lib/services/safety";
import { catalog, member, resetDb } from "./helpers";

beforeEach(resetDb);

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
async function plan(hostId: string, extra: Record<string, unknown> = {}) {
  const { hotspot } = await catalog();
  return createHangout(hostId, {
    title: "Chai run",
    description: "Quick chai and a walk around.",
    category: "food",
    hotspotId: hotspot.id,
    startsAt: inHours(2),
    endsAt: inHours(4),
    capacity: 3,
    joinPolicy: "OPEN",
    visibility: "MEMBERS",
    ...extra,
  });
}

describe("Hangouts", () => {
  it("concurrent joins never oversubscribe (capacity includes host)", async () => {
    const host = await member();
    const { id } = await plan(host.id, { capacity: 4 });
    const joiners = await Promise.all(Array.from({ length: 10 }, () => member()));
    const results = await Promise.allSettled(joiners.map((j) => joinHangout(j.id, id)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(await db.hangoutMember.count({ where: { hangoutId: id, status: "ACCEPTED" } })).toBe(4);
    const h = await getHangout(host.id, id);
    expect(h.status).toBe("FULL");
  });

  it("approval flow: only the host can approve, and approvals respect capacity", async () => {
    const host = await member();
    const { id } = await plan(host.id, { capacity: 2, joinPolicy: "APPROVAL" });
    const a = await member();
    const b = await member();
    expect((await joinHangout(a.id, id)).status).toBe("REQUESTED");
    expect((await joinHangout(b.id, id)).status).toBe("REQUESTED");
    await expect(decideRequest(a.id, id, b.id, "approve")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(cancelHangout(a.id, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await decideRequest(host.id, id, a.id, "approve");
    await expect(decideRequest(host.id, id, b.id, "approve")).rejects.toMatchObject({
      code: "LIMIT_REACHED",
    });
  });

  it("friends-only hangouts are invisible to non-friends", async () => {
    const host = await member();
    const stranger = await member();
    const { id } = await plan(host.id, { visibility: "FRIENDS" });
    expect((await feed(stranger.id)).map((h) => h.id)).not.toContain(id);
    await expect(getHangout(stranger.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(joinHangout(stranger.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("removed participants lose group chat access and cannot rejoin", async () => {
    const host = await member();
    const p = await member();
    const { id } = await plan(host.id);
    await joinHangout(p.id, id);
    const convo = await db.conversation.findUniqueOrThrow({ where: { hangoutId: id } });
    await requireConversationMember(p.id, convo.id);
    await removeParticipant(host.id, id, p.id);
    await expect(requireConversationMember(p.id, convo.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(joinHangout(p.id, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("validates times and hides hangouts across blocks", async () => {
    const host = await member();
    await expect(plan(host.id, { startsAt: inHours(5), endsAt: inHours(4) })).rejects.toBeTruthy();
    await expect(
      plan(host.id, { startsAt: inHours(-5), endsAt: inHours(-4) }),
    ).rejects.toBeTruthy();
    const { id } = await plan(host.id);
    const blocked = await member();
    await blockUser(host.id, { targetId: blocked.id });
    expect((await feed(blocked.id)).map((h) => h.id)).not.toContain(id);
    await expect(joinHangout(blocked.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("requires the Hangouts mode", async () => {
    const host = await member({ modes: ["SPARK"] });
    await expect(plan(host.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("Free right now", () => {
  const quick = async (hostId: string, extra: Record<string, unknown> = {}) => {
    const { hotspot } = await catalog();
    return createQuickHangout(hostId, {
      plan: "chai",
      hotspotId: hotspot.id,
      inMinutes: 10,
      capacity: 4,
      visibility: "MEMBERS",
      ...extra,
    });
  };
  const befriend = (a: string, b: string) => {
    const [userLowId, userHighId] = [a, b].sort() as [string, string];
    return db.friendship.create({ data: { userLowId, userHighId, status: "ACTIVE" } });
  };

  it("starts when it says, ends 45 minutes later, and anyone in Hangouts can join", async () => {
    const host = await member();
    const other = await member();
    const { id } = await quick(host.id);
    const h = await db.hangout.findUniqueOrThrow({ where: { id } });
    expect(Math.abs(h.startsAt.getTime() - Date.now() - 10 * 60_000)).toBeLessThan(5_000);
    expect(h.endsAt.getTime() - h.startsAt.getTime()).toBe(45 * 60_000);
    expect((await feed(other.id)).find((x) => x.id === id)).toMatchObject({ quick: true });
    expect((await joinHangout(other.id, id)).status).toBe("ACCEPTED");
  });

  it("allows one at a time, even when two are sent together", async () => {
    const host = await member();
    const r = await Promise.allSettled([quick(host.id), quick(host.id), quick(host.id)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const { id } = await db.hangout.findFirstOrThrow({ where: { hostId: host.id } });
    await cancelHangout(host.id, id);
    await quick(host.id);
  });

  it("only accepts the listed plans, times and spots", async () => {
    const host = await member();
    await expect(quick(host.id, { plan: "weed" })).rejects.toBeTruthy();
    await expect(quick(host.id, { inMinutes: 600 })).rejects.toBeTruthy();
    await expect(quick(host.id, { capacity: 50 })).rejects.toBeTruthy();
    await expect(quick(host.id, { hotspotId: "nowhere" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("puts up a sutta break without naming it in the notification", async () => {
    const host = await member();
    const friend = await member();
    await befriend(host.id, friend.id);
    const { id } = await quick(host.id, { plan: "sutta" });
    expect((await db.hangout.findUniqueOrThrow({ where: { id } })).title).toBe("Sutta break");
    const n = await db.notification.findFirstOrThrow({ where: { refId: id, userId: friend.id } });
    expect(JSON.stringify(n)).not.toMatch(/sutta|smok/i);
  });

  it("tells friends who use Hangouts, and nobody who is blocked or a stranger", async () => {
    const host = await member();
    const friend = await member();
    const blocked = await member();
    const stranger = await member();
    await befriend(host.id, friend.id);
    await befriend(host.id, blocked.id);
    await db.block.create({ data: { actorId: blocked.id, targetId: host.id } });
    const { id } = await quick(host.id, { visibility: "FRIENDS" });
    const told = await db.notification.findMany({ where: { type: "FRIEND_FREE", refId: id } });
    expect(told.map((n) => n.userId)).toEqual([friend.id]);
    expect((await feed(stranger.id)).some((x) => x.id === id)).toBe(false);
    await expect(joinHangout(stranger.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
