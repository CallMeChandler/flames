import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { blockUser, createReport } from "@/lib/services/safety";
import { takeAction } from "@/lib/services/admin";
import { requireConversationMember } from "@/lib/services/chat";
import {
  createMissedConnection,
  decideMissedConnection,
  decideReply,
  expireMissedConnections,
  missedConnectionQueue,
  missedConnectionsForHangout,
  replyToMissedConnection,
  screenMissedConnection,
} from "@/lib/services/missed-connections";
import { catalog, member, resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
  process.env.FEATURE_MISSED_CONNECTIONS = "true";
  resetEnvCache();
});

/** A hangout that ran from 3h ago to 1h ago, with host + accepted attendees. */
async function pastHangout(attendees: string[], others: { requested?: string[] } = {}) {
  const { hotspot } = await catalog();
  const host = await member({ name: "Host" });
  const h = await db.hangout.create({
    data: {
      hostId: host.id,
      hotspotId: hotspot.id,
      title: "Chess evening",
      description: "Casual games at the test spot.",
      category: "games",
      startsAt: new Date(Date.now() - 3 * 3600_000),
      endsAt: new Date(Date.now() - 3600_000),
      capacity: 10,
      status: "OPEN",
      members: {
        create: [
          { userId: host.id, role: "HOST", status: "ACCEPTED" },
          ...attendees.map((userId) => ({ userId, status: "ACCEPTED" as const })),
          ...(others.requested ?? []).map((userId) => ({ userId, status: "REQUESTED" as const })),
        ],
      },
    },
  });
  return { hangoutId: h.id, host };
}
async function staff() {
  const m = await member();
  await db.staffRole.create({ data: { userId: m.id, role: "MODERATOR" } });
  return m;
}
const MOMENT = "We talked about the Sicilian defence at the end and I never caught your name.";

describe("Missed connections", () => {
  it("only attendees can post or see posts, and nothing is visible before staff approval", async () => {
    const a = await member({ name: "Author" });
    const b = await member({ name: "Attendee" });
    const pending = await member();
    const outsider = await member();
    const { hangoutId } = await pastHangout([a.id, b.id], { requested: [pending.id] });
    await expect(
      createMissedConnection(outsider.id, hangoutId, { body: MOMENT }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      createMissedConnection(pending.id, hangoutId, { body: MOMENT }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const post = await createMissedConnection(a.id, hangoutId, { body: MOMENT });
    expect(post.status).toBe("PENDING");
    expect((await missedConnectionsForHangout(b.id, hangoutId)).posts).toHaveLength(0);
    await expect(missedConnectionsForHangout(outsider.id, hangoutId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const mod = await staff();
    await decideMissedConnection(mod.id, post.id, "approve", "OK");
    const view = await missedConnectionsForHangout(b.id, hangoutId);
    expect(view.posts).toHaveLength(1);
    // Anonymous to readers.
    expect(JSON.stringify(view)).not.toContain(a.id);
    expect(JSON.stringify(view)).not.toContain("Author");
  });

  it("refuses contact details and flags appearance descriptions for the moderator", async () => {
    for (const bad of [
      "Text me on 98765 43210 please, it was fun",
      "my insta is chess.guy, say hi sometime",
      "find me @chessguy we had a great game",
      "email me at me@example.com about the game",
    ])
      expect(() => screenMissedConnection(bad)).toThrow(/contact details/);
    expect(screenMissedConnection("You were wearing a red hoodie by the window").flagged).toBe(
      true,
    );
    expect(screenMissedConnection(MOMENT).flagged).toBe(false);
    const a = await member();
    const { hangoutId } = await pastHangout([a.id]);
    await createMissedConnection(a.id, hangoutId, {
      body: "You had glasses and we laughed about the clock",
    });
    const mod = await staff();
    expect((await missedConnectionQueue(mod.id))[0]!.flagged).toBe(true);
  });

  it("'that might be me' reveals the responder to the author only; accepting connects them", async () => {
    const a = await member({ name: "Author" });
    const b = await member({ name: "Responder" });
    const c = await member({ name: "Bystander" });
    const { hangoutId } = await pastHangout([a.id, b.id, c.id]);
    const post = await createMissedConnection(a.id, hangoutId, { body: MOMENT });
    await expect(replyToMissedConnection(b.id, post.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await decideMissedConnection((await staff()).id, post.id, "approve", "OK");
    await replyToMissedConnection(b.id, post.id);
    await replyToMissedConnection(b.id, post.id); // idempotent
    const mine = (await missedConnectionsForHangout(a.id, hangoutId)).mine!;
    expect(mine.replies).toHaveLength(1);
    expect(mine.replies[0]!.person.displayName).toBe("Responder");
    // Bystanders never learn who responded.
    expect(JSON.stringify(await missedConnectionsForHangout(c.id, hangoutId))).not.toContain(
      "Responder",
    );
    // Only the author decides.
    await expect(decideReply(c.id, mine.replies[0]!.id, true)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const { conversationId } = await decideReply(a.id, mine.replies[0]!.id, true);
    await requireConversationMember(b.id, conversationId!);
    await requireConversationMember(a.id, conversationId!);
  });

  it("blocks hide posts both ways and stop responses", async () => {
    const a = await member();
    const b = await member();
    const { hangoutId } = await pastHangout([a.id, b.id]);
    const post = await createMissedConnection(a.id, hangoutId, { body: MOMENT });
    await decideMissedConnection((await staff()).id, post.id, "approve", "OK");
    await blockUser(a.id, { targetId: b.id });
    expect((await missedConnectionsForHangout(b.id, hangoutId)).posts).toHaveLength(0);
    await expect(replyToMissedConnection(b.id, post.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("posting closes 3 days after the hangout; approved posts expire; reports remove them", async () => {
    const a = await member();
    const b = await member();
    const { hangoutId } = await pastHangout([a.id, b.id]);
    await db.hangout.update({
      where: { id: hangoutId },
      data: {
        endsAt: new Date(Date.now() - 4 * 86400_000),
        startsAt: new Date(Date.now() - 4 * 86400_000 - 3600_000),
      },
    });
    await expect(createMissedConnection(a.id, hangoutId, { body: MOMENT })).rejects.toMatchObject({
      code: "VALIDATION",
    });

    const fresh = await pastHangout([a.id, b.id]);
    const post = await createMissedConnection(a.id, fresh.hangoutId, { body: MOMENT });
    const mod = await staff();
    await decideMissedConnection(mod.id, post.id, "approve", "OK");
    const outsider = await member();
    await expect(
      createReport(outsider.id, {
        targetType: "MISSED_CONNECTION",
        targetId: post.id,
        reason: "HARASSMENT",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const rep = await createReport(b.id, {
      targetType: "MISSED_CONNECTION",
      targetId: post.id,
      reason: "HARASSMENT",
    });
    await takeAction(mod.id, {
      reportId: rep.id,
      action: "remove_missed_connection",
      reasonCode: "IDENTIFYING",
    });
    expect((await missedConnectionsForHangout(b.id, fresh.hangoutId)).posts).toHaveLength(0);

    const c = await member();
    const third = await pastHangout([c.id]);
    const p2 = await createMissedConnection(c.id, third.hangoutId, { body: MOMENT });
    await decideMissedConnection(mod.id, p2.id, "approve", "OK");
    await db.missedConnection.update({
      where: { id: p2.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await expireMissedConnections()).toBe(1);
  });
});
