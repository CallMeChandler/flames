import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { addCrush, respondToLike, sendLike } from "@/lib/services/spark";
import { sendMessage, listMessages } from "@/lib/services/chat";
import { createReport, blockUser } from "@/lib/services/safety";
import { deleteAccount, exportData, revokeConsent } from "@/lib/services/account";
import { takeAction } from "@/lib/services/admin";
import { assertMember } from "@/lib/authorization/actor";
import { createHangout, joinHangout } from "@/lib/services/hangouts";
import { catalog, member, resetDb } from "./helpers";

beforeEach(resetDb);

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

describe("Reports", () => {
  it("only includes evidence from conversations the reporter belongs to", async () => {
    const { a, b, convoId } = await matched();
    const m = await sendMessage(b.id, convoId, {
      clientMessageId: "c-evid0001",
      body: "rude message",
    });
    const other = await matched();
    const foreign = await sendMessage(other.a.id, other.convoId, {
      clientMessageId: "c-foreign1",
      body: "private elsewhere",
    });
    const { id } = await createReport(a.id, {
      targetType: "USER",
      targetId: b.id,
      reason: "HARASSMENT",
      evidenceMessageIds: [m.id, foreign.id],
    });
    const report = await db.report.findUniqueOrThrow({ where: { id } });
    const json = JSON.stringify(report.evidence);
    expect(json).toContain("rude message");
    expect(json).not.toContain("private elsewhere");
  });

  it("cannot report a message from a conversation you're not in", async () => {
    const { b, convoId } = await matched();
    const m = await sendMessage(b.id, convoId, { clientMessageId: "c-outsid01", body: "hi" });
    const outsider = await member();
    await expect(
      createReport(outsider.id, { targetType: "MESSAGE", targetId: m.id, reason: "SPAM" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("moderation actions are audited and suspension revokes sessions and access", async () => {
    const mod = await member();
    await db.staffRole.create({ data: { userId: mod.id, role: "MODERATOR" } });
    const bad = await member();
    await db.session.create({
      data: {
        id: crypto.randomUUID(),
        token: crypto.randomUUID(),
        userId: bad.id,
        expiresAt: new Date(Date.now() + 86400_000),
      },
    });
    const { id } = await createReport(mod.id, {
      targetType: "USER",
      targetId: bad.id,
      reason: "SPAM",
    });
    await takeAction(mod.id, { reportId: id, action: "suspend", reasonCode: "SPAM_CONFIRMED" });
    expect(await db.session.count({ where: { userId: bad.id } })).toBe(0);
    await expect(assertMember(bad.id)).rejects.toMatchObject({ code: "INELIGIBLE" });
    expect(
      await db.auditLog.count({ where: { action: "moderation.suspend", actorId: mod.id } }),
    ).toBe(1);
    expect((await db.report.findUniqueOrThrow({ where: { id } })).status).toBe("ACTIONED");
  });
});

describe("Group chats and blocks", () => {
  it("hides a blocked member's messages in shared group chats without removing anyone", async () => {
    const { hotspot } = await catalog();
    const host = await member();
    const x = await member();
    const { id } = await createHangout(host.id, {
      title: "Group test",
      description: "A group chat test hangout.",
      category: "food",
      hotspotId: hotspot.id,
      startsAt: new Date(Date.now() + 3600_000).toISOString(),
      endsAt: new Date(Date.now() + 7200_000).toISOString(),
      capacity: 5,
      joinPolicy: "OPEN",
      visibility: "MEMBERS",
    });
    await joinHangout(x.id, id);
    const convo = await db.conversation.findUniqueOrThrow({ where: { hangoutId: id } });
    await sendMessage(x.id, convo.id, { clientMessageId: "c-group001", body: "hello group" });
    await blockUser(host.id, { targetId: x.id });
    const hostView = await listMessages(host.id, convo.id);
    expect(hostView.items.map((m) => m.body)).not.toContain("hello group");
    expect((await listMessages(x.id, convo.id)).items.map((m) => m.body)).toContain("hello group");
  });
});

describe("Account", () => {
  it("export contains own outbound data only — never incoming crushes", async () => {
    const a = await member();
    const b = await member();
    await addCrush(b.id, { targetId: a.id });
    const data = await exportData(a.id);
    expect(data.crushesSent).toHaveLength(0);
    expect(JSON.stringify(data)).not.toContain(b.id);
  });

  it("deletion erases authored messages and cascades personal data", async () => {
    const { a, b, convoId } = await matched();
    await sendMessage(a.id, convoId, { clientMessageId: "c-delete01", body: "soon gone" });
    await deleteAccount(a.id, "DELETE");
    expect(await db.user.count({ where: { id: a.id } })).toBe(0);
    expect(await db.profile.count({ where: { userId: a.id } })).toBe(0);
    expect(await db.photo.count({ where: { ownerId: a.id } })).toBe(0);
    expect(await db.message.count({ where: { body: "soon gone" } })).toBe(0);
    expect(await db.auditLog.count({ where: { action: "account.deleted", targetId: a.id } })).toBe(
      1,
    );
    await expect(deleteAccount(b.id, "nope")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("withdrawing lifestyle consent stops matching use", async () => {
    const a = await member();
    await db.lifestylePreference.create({
      data: {
        userId: a.id,
        category: "DRINKING",
        value: "socially",
        visibility: "PUBLIC",
        matchingConsent: true,
      },
    });
    await revokeConsent(a.id, "LIFESTYLE_MATCHING");
    expect(
      (await db.lifestylePreference.findFirstOrThrow({ where: { userId: a.id } })).matchingConsent,
    ).toBe(false);
  });
});
