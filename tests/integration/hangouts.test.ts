import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  cancelHangout,
  createHangout,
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
