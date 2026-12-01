import "server-only";
import { z } from "zod";
import { canonicalPair, db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { audit } from "@/lib/audit";
import { enqueue, kickOutbox } from "@/lib/notifications/outbox";
import { REPORT_REASONS } from "@/lib/validation/domain";
import { miniProfiles } from "./profile-dto";
import { invalidateDoubleDates } from "./double-dates";

/**
 * Block: immediate and cross-mode. Stops discovery both ways, closes 1:1 chats, invalidates
 * pending likes, crushes and friend requests in both directions. The blocked person is not told.
 */
export async function blockUser(actorId: string, raw: unknown) {
  const { targetId } = z.object({ targetId: z.string().min(1) }).parse(raw);
  if (targetId === actorId) throw new AppError("VALIDATION", "You can't block yourself");
  const target = await db.user.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!target) throw new AppError("NOT_FOUND", "Not found");
  await rateLimit(`block:${actorId}`, 50, 86400);
  const [lo, hi] = canonicalPair(actorId, targetId);
  const pair = {
    OR: [
      { senderId: actorId, recipientId: targetId },
      { senderId: targetId, recipientId: actorId },
    ],
  };
  await db.$transaction(async (tx) => {
    await tx.block.upsert({
      where: { actorId_targetId: { actorId, targetId } },
      create: { actorId, targetId },
      update: {},
    });
    await invalidateDoubleDates(tx, { users: [actorId, targetId] });
    await tx.like.updateMany({
      where: { status: "PENDING", ...pair },
      data: { status: "INVALIDATED" },
    });
    await tx.friendRequest.updateMany({
      where: { status: "PENDING", ...pair },
      data: { status: "INVALIDATED" },
    });
    await tx.crush.updateMany({
      where: {
        status: "ACTIVE",
        OR: [
          { actorId, targetId },
          { actorId: targetId, targetId: actorId },
        ],
      },
      data: { status: "INVALIDATED" },
    });
    const match = await tx.match.findFirst({
      where: { userLowId: lo, userHighId: hi, status: "ACTIVE" },
      include: { conversation: true },
    });
    if (match) {
      await tx.match.update({
        where: { id: match.id },
        data: { status: "UNMATCHED", unmatchedAt: new Date(), unmatchedById: actorId },
      });
    }
    const friendship = await tx.friendship.findFirst({
      where: { userLowId: lo, userHighId: hi, status: "ACTIVE" },
      include: { conversation: true },
    });
    if (friendship)
      await tx.friendship.update({
        where: { id: friendship.id },
        data: { status: "REMOVED", removedAt: new Date() },
      });
    for (const c of [match?.conversation, friendship?.conversation]) {
      if (!c) continue;
      await tx.conversationMember.updateMany({
        where: { conversationId: c.id },
        data: { status: "REMOVED", leftAt: new Date() },
      });
      await tx.conversation.update({ where: { id: c.id }, data: { archivedAt: new Date() } });
      await enqueue(tx, "conversation.updated", c.id, `block:${c.id}:${Date.now()}`, {
        kind: "realtime",
        userIds: [actorId, targetId],
        event: { type: "conversation.updated", conversationId: c.id },
      });
    }
    // Pending requests to join the blocker's hangouts are declined (without saying why).
    await tx.hangoutMember.updateMany({
      where: { userId: targetId, status: "REQUESTED", hangout: { hostId: actorId } },
      data: { status: "DECLINED", decidedAt: new Date() },
    });
    await audit(tx, { actorId, action: "block.created", targetType: "user", targetId });
  });
  kickOutbox();
}

export async function unblockUser(actorId: string, targetId: string) {
  await db.block.deleteMany({ where: { actorId, targetId } });
  await audit(db, { actorId, action: "block.removed", targetType: "user", targetId });
}

export async function listBlocked(actorId: string) {
  const rows = await db.block.findMany({ where: { actorId }, orderBy: { createdAt: "desc" } });
  const minis = await miniProfiles(rows.map((r) => r.targetId));
  return rows.map((r) => ({
    userId: r.targetId,
    displayName: minis.get(r.targetId)?.displayName ?? "Member",
    blockedAt: r.createdAt,
  }));
}

export const reportSchema = z.object({
  targetType: z.enum([
    "USER",
    "MESSAGE",
    "HANGOUT",
    "PHOTO",
    "PROMPT_ANSWER",
    "CIRCLE",
    "MISSED_CONNECTION",
  ]),
  targetId: z.string().min(1),
  reason: z.enum(REPORT_REASONS.map((r) => r.value) as [string, ...string[]]),
  details: z.string().trim().max(1000).optional(),
  evidenceMessageIds: z.array(z.string()).max(20).default([]),
  alsoBlock: z.boolean().default(false),
});

/**
 * Reports must reference something the reporter can legitimately see. Evidence is limited to
 * messages the reporter explicitly selected from conversations they belong to.
 */
export async function createReport(reporterId: string, raw: unknown) {
  const input = reportSchema.parse(raw);
  await rateLimit(`report:${reporterId}`, 20, 86400);
  let targetUserId: string | null = null;
  switch (input.targetType) {
    case "USER": {
      const u = await db.user.findUnique({ where: { id: input.targetId }, select: { id: true } });
      targetUserId = u?.id ?? null;
      break;
    }
    case "MESSAGE": {
      const m = await db.message.findUnique({ where: { id: input.targetId } });
      if (m) {
        const member = await db.conversationMember.findUnique({
          where: {
            conversationId_userId: { conversationId: m.conversationId, userId: reporterId },
          },
        });
        if (member) targetUserId = m.senderId;
        else throw new AppError("NOT_FOUND", "Not found");
      }
      break;
    }
    case "HANGOUT":
      targetUserId =
        (await db.hangout.findUnique({ where: { id: input.targetId } }))?.hostId ?? null;
      break;
    case "PHOTO":
      targetUserId =
        (await db.photo.findUnique({ where: { id: input.targetId } }))?.ownerId ?? null;
      break;
    case "PROMPT_ANSWER":
      targetUserId =
        (await db.promptAnswer.findUnique({ where: { id: input.targetId } }))?.userId ?? null;
      break;
    case "CIRCLE": {
      // Only circles the reporter can see: open ones, or ones they belong to / were invited to.
      const c = await db.circle.findFirst({
        where: {
          id: input.targetId,
          removedAt: null,
          OR: [
            { visibility: "OPEN" },
            { members: { some: { userId: reporterId, status: { in: ["ACTIVE", "INVITED"] } } } },
          ],
        },
        select: { createdById: true },
      });
      targetUserId = c?.createdById ?? null;
      break;
    }
    case "MISSED_CONNECTION": {
      // Only attendees of the hangout (who are the only people who can see it) may report it.
      const p = await db.missedConnection.findUnique({ where: { id: input.targetId } });
      const seat = p
        ? await db.hangoutMember.findUnique({
            where: { hangoutId_userId: { hangoutId: p.hangoutId, userId: reporterId } },
          })
        : null;
      targetUserId = p && seat?.status === "ACCEPTED" ? p.authorId : null;
      break;
    }
  }
  if (!targetUserId) throw new AppError("NOT_FOUND", "Not found");
  if (targetUserId === reporterId) throw new AppError("VALIDATION", "You can't report yourself");

  const evidence: {
    messageId: string;
    body: string;
    type: string;
    sentAt: string;
    fromReportedUser: boolean;
  }[] = [];
  if (input.evidenceMessageIds.length) {
    const msgs = await db.message.findMany({ where: { id: { in: input.evidenceMessageIds } } });
    for (const m of msgs) {
      const member = await db.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId: m.conversationId, userId: reporterId } },
      });
      if (!member) continue; // silently drop anything the reporter can't see
      evidence.push({
        messageId: m.id,
        body: m.body,
        type: m.type,
        sentAt: m.createdAt.toISOString(),
        fromReportedUser: m.senderId === targetUserId,
      });
    }
  }
  const report = await db.report.create({
    data: {
      reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetUserId,
      reason: input.reason as Prisma.ReportCreateInput["reason"],
      details: input.details ?? null,
      evidence: evidence as Prisma.InputJsonValue,
    },
  });
  await audit(db, {
    actorId: reporterId,
    action: "report.created",
    targetType: "report",
    targetId: report.id,
    metadata: { reason: input.reason, targetType: input.targetType },
  });
  if (input.alsoBlock) await blockUser(reporterId, { targetId: targetUserId });
  return { id: report.id };
}
