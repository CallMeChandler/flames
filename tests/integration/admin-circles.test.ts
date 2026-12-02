import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { claimReport, overview, reportQueue, takeAction } from "@/lib/services/admin";
import { createReport } from "@/lib/services/safety";
import {
  circleInviteCandidates,
  createCircle,
  inviteToCircle,
  joinCircle,
  listCircles,
  respondFriendRequest,
  sendFriendRequest,
} from "@/lib/services/circle";
import { requireConversationMember } from "@/lib/services/chat";
import { member, resetDb } from "./helpers";

beforeEach(resetDb);

async function staff(role: "MODERATOR" | "ADMIN" = "MODERATOR") {
  const m = await member();
  await db.staffRole.create({ data: { userId: m.id, role } });
  return m;
}

async function friends(a: string, b: string) {
  const r = (await sendFriendRequest(a, { recipientId: b })) as { requestId?: string };
  const req = await db.friendRequest.findFirstOrThrow({ where: { senderId: a, recipientId: b } });
  await respondFriendRequest(b, r.requestId ?? req.id, "accept");
}

describe("Report claiming", () => {
  it("lets exactly one of two concurrent moderators claim a report", async () => {
    const [m1, m2] = [await staff(), await staff()];
    const a = await member();
    const b = await member();
    const { id } = await createReport(a.id, {
      targetType: "USER",
      targetId: b.id,
      reason: "SPAM",
    });
    const results = await Promise.allSettled([
      claimReport(m1.id, "MODERATOR", id),
      claimReport(m2.id, "MODERATOR", id),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const r = await db.report.findUniqueOrThrow({ where: { id } });
    expect(r.status).toBe("IN_REVIEW");
    expect([m1.id, m2.id]).toContain(r.assignedToId);
  });

  it("only the claimant (or an admin) can release, and staff can't claim reports about themselves", async () => {
    const mod = await staff();
    const other = await staff();
    const admin = await staff("ADMIN");
    const a = await member();
    const { id } = await createReport(a.id, {
      targetType: "USER",
      targetId: mod.id,
      reason: "SPAM",
    });
    await expect(claimReport(mod.id, "MODERATOR", id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await claimReport(other.id, "MODERATOR", id);
    const third = await staff();
    await expect(claimReport(third.id, "MODERATOR", id, true)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await claimReport(admin.id, "ADMIN", id, true);
    expect((await db.report.findUniqueOrThrow({ where: { id } })).status).toBe("OPEN");
  });

  it("orders the queue by severity and supports 'assigned to me'", async () => {
    const mod = await staff();
    const a = await member();
    const b = await member();
    await createReport(a.id, { targetType: "USER", targetId: b.id, reason: "SPAM" });
    const urgent = await createReport(a.id, {
      targetType: "USER",
      targetId: b.id,
      reason: "UNDERAGE",
    });
    const q = await reportQueue(mod.id, "OPEN");
    expect(q[0]!.id).toBe(urgent.id);
    expect(q[0]!.priority).toBe("URGENT");
    await claimReport(mod.id, "MODERATOR", urgent.id);
    const mine = await reportQueue(mod.id, "IN_REVIEW", { mine: true });
    expect(mine.map((r) => r.id)).toEqual([urgent.id]);
    // Queue rows never expose reporter identity.
    expect(Object.keys(mine[0]!)).not.toContain("reporterId");
  });
});

describe("Overview metrics", () => {
  it("returns aggregates only and masks small counts", async () => {
    const mod = await staff();
    await member();
    const o = await overview(mod.id);
    // Fixture members are demo accounts, so real-member counts are 0 here.
    expect(o.members).toBe("0");
    expect(JSON.stringify(o)).not.toMatch(/userId|email|displayName/);
    await db.profile.updateMany({ data: { isDemo: false } });
    const o2 = await overview(mod.id);
    expect(o2.members).toBe("<5");
    expect(o2.onboardingRate).toBeNull();
    const log = await db.auditLog.findFirst({ where: { action: "admin.view_overview" } });
    expect(log?.actorId).toBe(mod.id);
  });
});

describe("Circle invitations and moderation", () => {
  it("owners see only their friends as invite candidates; non-owners are refused", async () => {
    const owner = await member();
    const friend = await member();
    const stranger = await member();
    await friends(owner.id, friend.id);
    const { id } = await createCircle(owner.id, {
      name: "Night owls",
      description: "Late-night study company.",
      visibility: "INVITE_ONLY",
    });
    const c = await circleInviteCandidates(owner.id, id);
    expect(c.map((x) => x.profile.userId)).toEqual([friend.id]);
    expect(c[0]!.state).toBe("CAN_INVITE");
    await expect(circleInviteCandidates(friend.id, id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(inviteToCircle(owner.id, id, stranger.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await inviteToCircle(owner.id, id, friend.id);
    expect((await circleInviteCandidates(owner.id, id))[0]!.state).toBe("INVITED");
    // Invite-only: a stranger can't join, the invitee can.
    await expect(joinCircle(stranger.id, id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await joinCircle(friend.id, id);
    expect((await circleInviteCandidates(owner.id, id))[0]!.state).toBe("MEMBER");
  });

  it("a circle can be reported by people who can see it, and removal closes it for everyone", async () => {
    const mod = await staff();
    const owner = await member();
    const joiner = await member();
    const outsider = await member();
    const { id } = await createCircle(owner.id, {
      name: "Board games",
      description: "Weekly board game nights.",
      visibility: "OPEN",
    });
    await joinCircle(joiner.id, id);
    const priv = await createCircle(owner.id, {
      name: "Secret club",
      description: "Invite-only circle here.",
      visibility: "INVITE_ONLY",
    });
    await expect(
      createReport(outsider.id, { targetType: "CIRCLE", targetId: priv.id, reason: "SPAM" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const rep = await createReport(joiner.id, {
      targetType: "CIRCLE",
      targetId: id,
      reason: "HATE",
    });
    const convo = await db.conversation.findUniqueOrThrow({ where: { circleId: id } });
    await requireConversationMember(joiner.id, convo.id);
    await takeAction(mod.id, { reportId: rep.id, action: "remove_circle", reasonCode: "HATE" });
    expect((await listCircles(joiner.id)).map((c) => c.id)).not.toContain(id);
    await expect(requireConversationMember(joiner.id, convo.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(requireConversationMember(owner.id, convo.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(joinCircle(outsider.id, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(
      await db.auditLog.count({ where: { action: "moderation.remove_circle", actorId: mod.id } }),
    ).toBe(1);
  });
});
