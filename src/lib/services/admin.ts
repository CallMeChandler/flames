import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { staffDecideEligibility } from "@/lib/eligibility/service";
import { assertNotBanned } from "./bans";
import { purgeMessageMedia } from "./chat";
import { gifUrl } from "@/lib/gifs";

/** Report queue. Moderators see the report, reporter-selected evidence and the reported item only. */
export async function reportQueue(
  staffId: string,
  status: "OPEN" | "IN_REVIEW" | "ACTIONED" | "DISMISSED" = "OPEN",
  opts: { mine?: boolean } = {},
) {
  const rows = await db.report.findMany({
    where: { status, ...(opts.mine ? { assignedToId: staffId } : {}) },
    // Most severe reasons first, then oldest. Severity order is a proposed default (see DECISIONS).
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  rows.sort((a, b) => severity(a.reason) - severity(b.reason));
  await audit(db, {
    actorId: staffId,
    action: "admin.view_report_queue",
    targetType: "report",
    metadata: { status, count: rows.length },
  });
  // Images/GIFs are viewable only when the reporter selected that message as evidence (or the
  // reported item itself is the message). Short-lived signed URLs; every view is audited above.
  const evidenceIds = rows.flatMap((r) => [
    ...(r.evidence as { messageId: string }[]).map((e) => e.messageId),
    ...(r.targetType === "MESSAGE" ? [r.targetId] : []),
  ]);
  const media = evidenceIds.length
    ? await db.message.findMany({
        where: { id: { in: evidenceIds } },
        select: {
          id: true,
          gifId: true,
          attachments: { where: { scanStatus: "CLEAN" }, select: { objectKey: true } },
        },
      })
    : [];
  const s = storage();
  const mediaUrl = new Map<string, string>();
  for (const m of media) {
    if (m.attachments[0])
      mediaUrl.set(m.id, await s.readUrl(m.attachments[0].objectKey, READ_URL_TTL));
    else if (m.gifId) mediaUrl.set(m.id, gifUrl(m.gifId));
  }
  return rows.map((r) => ({
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    targetUserId: r.targetUserId,
    reason: r.reason,
    details: r.details,
    evidence: (r.evidence as { messageId: string }[]).map((e) => ({
      ...e,
      mediaUrl: mediaUrl.get(e.messageId) ?? null,
    })),
    targetMediaUrl: r.targetType === "MESSAGE" ? (mediaUrl.get(r.targetId) ?? null) : null,
    status: r.status,
    priority: severity(r.reason) === 0 ? "URGENT" : severity(r.reason) === 1 ? "HIGH" : "NORMAL",
    assignedToMe: r.assignedToId === staffId,
    assigned: !!r.assignedToId,
    createdAt: r.createdAt,
  }));
}

const URGENT = new Set(["UNDERAGE", "EXPLOITATION", "NONCONSENSUAL_IMAGERY"]);
const HIGH = new Set(["UNSAFE_MEETUP", "HARASSMENT", "SUBSTANCE_PROCUREMENT", "HATE"]);
function severity(reason: string) {
  return URGENT.has(reason) ? 0 : HIGH.has(reason) ? 1 : 2;
}

/**
 * Claim (or release) a report so two moderators don't work the same case. Claiming moves it to
 * IN_REVIEW; releasing returns it to OPEN. Only the claimant (or an admin) can release.
 */
export async function claimReport(
  staffId: string,
  role: "MODERATOR" | "ADMIN",
  reportId: string,
  release = false,
) {
  await db.$transaction(async (tx) => {
    const r = await tx.report.findUnique({ where: { id: reportId } });
    if (!r) throw new AppError("NOT_FOUND", "Report not found");
    if (r.targetUserId === staffId)
      throw new AppError("FORBIDDEN", "You can't review a report about yourself");
    if (release) {
      if (r.status !== "IN_REVIEW") throw new AppError("CONFLICT", "Report isn't claimed");
      if (r.assignedToId !== staffId && role !== "ADMIN")
        throw new AppError("FORBIDDEN", "Only the moderator who claimed it can release it");
      await tx.report.update({
        where: { id: r.id },
        data: { status: "OPEN", assignedToId: null },
      });
    } else {
      // Conditional update: two moderators claiming at once can't both win.
      const res = await tx.report.updateMany({
        where: { id: r.id, status: "OPEN", assignedToId: null },
        data: { status: "IN_REVIEW", assignedToId: staffId },
      });
      if (res.count === 0) throw new AppError("CONFLICT", "Someone else already claimed this");
    }
    await audit(tx, {
      actorId: staffId,
      action: release ? "report.released" : "report.claimed",
      targetType: "report",
      targetId: r.id,
    });
  });
}

/**
 * Aggregate counts only, for the pilot metrics in the PRD. No per-user rows, no message content,
 * no crush, lifestyle or verification detail. Small counts are reported as "<5" so a single
 * person's state can't be inferred from the dashboard.
 */
export async function overview(staffId: string) {
  const weekAgo = new Date(Date.now() - 7 * 86400_000);
  const [
    profiles,
    completed,
    verified,
    activeWeek,
    matchesWeek,
    friendshipsWeek,
    hangoutsWeek,
    openReports,
    inReview,
    resolved,
  ] = await Promise.all([
    db.profile.count({ where: { isDemo: false, status: { not: "DELETED" } } }),
    db.profile.count({ where: { isDemo: false, onboardingCompletedAt: { not: null } } }),
    db.eligibility.count({
      where: { photoStatus: "PASSED", user: { profile: { isDemo: false } } },
    }),
    db.profile.count({
      where: { isDemo: false, status: "ACTIVE", lastActiveDay: { gte: weekAgo } },
    }),
    db.match.count({ where: { createdAt: { gte: weekAgo } } }),
    db.friendship.count({ where: { createdAt: { gte: weekAgo } } }),
    db.hangout.count({ where: { isDemo: false, startsAt: { gte: weekAgo, lte: new Date() } } }),
    db.report.count({ where: { status: "OPEN" } }),
    db.report.count({ where: { status: "IN_REVIEW" } }),
    db.report.findMany({
      where: { resolvedAt: { gte: new Date(Date.now() - 30 * 86400_000) } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);
  const hours = resolved
    .map((r) => (r.resolvedAt!.getTime() - r.createdAt.getTime()) / 3600_000)
    .sort((a, b) => a - b);
  const median = hours.length ? hours[Math.floor(hours.length / 2)]! : null;
  await audit(db, { actorId: staffId, action: "admin.view_overview", targetType: "metrics" });
  const k = (n: number) => (n > 0 && n < 5 ? "<5" : String(n));
  return {
    generatedAt: new Date().toISOString(),
    members: k(profiles),
    onboardingCompleted: k(completed),
    onboardingRate: profiles >= 5 ? Math.round((completed / profiles) * 100) : null,
    photoVerified: k(verified),
    activeLast7Days: k(activeWeek),
    matchesLast7Days: k(matchesWeek),
    friendshipsLast7Days: k(friendshipsWeek),
    hangoutsLast7Days: k(hangoutsWeek),
    reportsOpen: openReports,
    reportsInReview: inReview,
    medianReportResolutionHours: median === null ? null : Math.round(median * 10) / 10,
    reportsResolved30Days: resolved.length,
  };
}

export const actionSchema = z.object({
  reportId: z.string().optional(),
  targetUserId: z.string().optional(),
  action: z.enum([
    "dismiss",
    "warn",
    "suspend",
    "unsuspend",
    "remove_photo",
    "remove_prompt",
    "cancel_hangout",
    "remove_message",
    "remove_circle",
    "remove_missed_connection",
  ]),
  reasonCode: z.string().min(2).max(40),
  notes: z.string().max(1000).optional(),
  contentId: z.string().optional(),
});

export async function takeAction(staffId: string, raw: unknown) {
  const input = actionSchema.parse(raw);
  const purgeAfter: string[] = [];
  await db.$transaction(async (tx) => {
    const report = input.reportId
      ? await tx.report.findUnique({ where: { id: input.reportId } })
      : null;
    const targetUserId = input.targetUserId ?? report?.targetUserId ?? null;
    if (targetUserId === staffId)
      throw new AppError("FORBIDDEN", "You can't action your own account");
    switch (input.action) {
      case "suspend":
        if (!targetUserId) throw new AppError("VALIDATION", "No user");
        await tx.profile.update({ where: { userId: targetUserId }, data: { status: "SUSPENDED" } });
        await tx.session.deleteMany({ where: { userId: targetUserId } });
        break;
      case "unsuspend":
        if (!targetUserId) throw new AppError("VALIDATION", "No user");
        await assertNotBanned(tx, targetUserId);
        await tx.profile.update({ where: { userId: targetUserId }, data: { status: "ACTIVE" } });
        break;
      case "remove_photo":
        await tx.photo.update({
          where: { id: input.contentId ?? report?.targetId ?? "" },
          data: { status: "REMOVED" },
        });
        break;
      case "remove_prompt":
        await tx.promptAnswer.update({
          where: { id: input.contentId ?? report?.targetId ?? "" },
          data: { moderation: "REJECTED" },
        });
        break;
      case "cancel_hangout":
        await tx.hangout.update({
          where: { id: input.contentId ?? report?.targetId ?? "" },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        break;
      case "remove_message":
        await tx.message.update({
          where: { id: input.contentId ?? report?.targetId ?? "" },
          data: { deletedAt: new Date(), body: "", gifId: null },
        });
        purgeAfter.push(input.contentId ?? report?.targetId ?? "");
        break;
      case "remove_circle": {
        const circleId = input.contentId ?? report?.targetId ?? "";
        const c = await tx.circle.update({
          where: { id: circleId },
          data: { removedAt: new Date() },
          include: { conversation: { select: { id: true } } },
        });
        if (c.conversation) {
          await tx.conversation.update({
            where: { id: c.conversation.id },
            data: { archivedAt: new Date() },
          });
          await tx.conversationMember.updateMany({
            where: { conversationId: c.conversation.id, status: "ACTIVE" },
            data: { status: "REMOVED", leftAt: new Date() },
          });
        }
        break;
      }
      case "remove_missed_connection":
        await tx.missedConnection.update({
          where: { id: input.contentId ?? report?.targetId ?? "" },
          data: { status: "REMOVED" },
        });
        break;
      case "warn":
      case "dismiss":
        break;
    }
    const action = await tx.moderationAction.create({
      data: {
        moderatorId: staffId,
        targetUserId,
        action: input.action,
        reasonCode: input.reasonCode,
        notes: input.notes ?? null,
        reportId: report?.id ?? null,
      },
    });
    if (report)
      await tx.report.update({
        where: { id: report.id },
        data: {
          status: input.action === "dismiss" ? "DISMISSED" : "ACTIONED",
          resolvedAt: new Date(),
          resolution: input.action,
          assignedToId: staffId,
        },
      });
    if (targetUserId && ["suspend", "warn"].includes(input.action))
      await tx.notification.create({
        data: { userId: targetUserId, type: "SAFETY", refId: action.id },
      });
    await audit(tx, {
      actorId: staffId,
      action: `moderation.${input.action}`,
      targetType: "user",
      targetId: targetUserId,
      metadata: { reasonCode: input.reasonCode, reportId: report?.id ?? null },
    });
  });
  for (const id of purgeAfter) await purgeMessageMedia(id);
}

/** Minimal user summary. No messages, no crushes, no lifestyle, no DOB (age band only). */
export async function userSummary(staffId: string, userId: string) {
  const [profile, elig, reports, actions] = await Promise.all([
    db.profile.findUnique({ where: { userId } }),
    db.eligibility.findUnique({ where: { userId } }),
    db.report.count({ where: { targetUserId: userId } }),
    db.moderationAction.findMany({
      where: { targetUserId: userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  if (!profile) throw new AppError("NOT_FOUND", "User not found");
  await audit(db, {
    actorId: staffId,
    action: "admin.view_user",
    targetType: "user",
    targetId: userId,
  });
  return {
    userId,
    displayName: profile.displayName,
    status: profile.status,
    onboardingCompleted: !!profile.onboardingCompletedAt,
    eligibility: elig
      ? {
          age: elig.ageStatus,
          ageMethod: elig.ageMethod,
          campus: elig.campusStatus,
          campusMethod: elig.campusMethod,
          photo: elig.photoStatus,
        }
      : null,
    reportsAgainst: reports,
    actions: actions.map((a) => ({
      action: a.action,
      reasonCode: a.reasonCode,
      createdAt: a.createdAt,
    })),
    isDemo: profile.isDemo,
  };
}

export async function searchUsers(staffId: string, q: string) {
  const term = q.trim();
  if (term.length < 2) return [];
  const rows = await db.profile.findMany({
    where: { OR: [{ userId: term }, { displayName: { startsWith: term, mode: "insensitive" } }] },
    select: { userId: true, displayName: true, status: true, isDemo: true },
    take: 25,
  });
  await audit(db, {
    actorId: staffId,
    action: "admin.search_users",
    targetType: "user",
    metadata: { results: rows.length },
  });
  return rows;
}

/** Photos needing human review (group/non-face). The liveness capture is never available. */
export async function photoReviewQueue(staffId: string) {
  const rows = await db.photo.findMany({
    where: { verificationState: "REVIEW_REQUIRED", status: "PENDING_REVIEW" },
    take: 50,
    orderBy: { createdAt: "asc" },
  });
  await audit(db, {
    actorId: staffId,
    action: "admin.view_photo_queue",
    targetType: "photo",
    metadata: { count: rows.length },
  });
  const s = storage();
  return Promise.all(
    rows.map(async (p) => ({
      id: p.id,
      ownerId: p.ownerId,
      url: await s.readUrl(p.objectKey, READ_URL_TTL),
      createdAt: p.createdAt,
    })),
  );
}

export async function decidePhoto(
  staffId: string,
  photoId: string,
  decision: "approve" | "reject",
  reasonCode: string,
) {
  await db.$transaction(async (tx) => {
    const p = await tx.photo.findUnique({ where: { id: photoId } });
    if (!p || p.verificationState !== "REVIEW_REQUIRED")
      throw new AppError("NOT_FOUND", "Photo not in review");
    await tx.photo.update({
      where: { id: photoId },
      data:
        decision === "approve"
          ? { status: "APPROVED", verificationState: "PASSED", faceMatch: false }
          : { status: "REJECTED", verificationState: "FAILED" },
    });
    await tx.moderationAction.create({
      data: {
        moderatorId: staffId,
        targetUserId: p.ownerId,
        action: `photo.${decision}`,
        reasonCode,
      },
    });
    await audit(tx, {
      actorId: staffId,
      action: `photo.${decision}`,
      targetType: "photo",
      targetId: photoId,
      metadata: { reasonCode },
    });
    await tx.notification.create({ data: { userId: p.ownerId, type: "VERIFICATION_UPDATE" } });
  });
}

export async function eligibilityQueue(staffId: string) {
  const rows = await db.eligibility.findMany({
    where: { OR: [{ ageStatus: "PENDING" }, { campusStatus: "PENDING" }] },
    include: { user: { select: { profile: { select: { displayName: true, isDemo: true } } } } },
    take: 100,
  });
  await audit(db, {
    actorId: staffId,
    action: "admin.view_eligibility_queue",
    targetType: "eligibility",
    metadata: { count: rows.length },
  });
  return rows.map((r) => ({
    userId: r.userId,
    displayName: r.user.profile?.displayName ?? "",
    age: r.ageStatus,
    campus: r.campusStatus,
    isDemo: r.user.profile?.isDemo ?? false,
  }));
}

export { staffDecideEligibility };

export async function auditLog(staffId: string, take = 100) {
  await audit(db, { actorId: staffId, action: "admin.view_audit_log", targetType: "audit_log" });
  return db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take });
}

export const hotspotSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/),
  name: z.string().min(2).max(60),
  aliases: z.array(z.string().max(40)).max(6).default([]),
  category: z.string().min(2).max(30),
  description: z.string().min(10).max(400),
  accessibilityNotes: z.string().max(300).optional().nullable(),
  mapX: z.number().int().min(0).max(1000).nullable(),
  mapY: z.number().int().min(0).max(1000).nullable(),
  active: z.boolean().default(true),
});

export async function upsertHotspot(staffId: string, raw: unknown) {
  const input = hotspotSchema.parse(raw);
  const h = await db.hotspot.upsert({
    where: { slug: input.slug },
    create: { ...input, isDemo: false },
    update: input,
  });
  await audit(db, {
    actorId: staffId,
    action: "hotspot.upsert",
    targetType: "hotspot",
    targetId: h.id,
  });
  return h;
}

export async function appealsQueue(staffId: string) {
  await audit(db, { actorId: staffId, action: "admin.view_appeals", targetType: "appeal" });
  return db.appeal.findMany({ where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 50 });
}

export async function decideAppeal(
  staffId: string,
  appealId: string,
  outcome: "UPHELD" | "OVERTURNED",
) {
  await db.$transaction(async (tx) => {
    const a = await tx.appeal.update({
      where: { id: appealId },
      data: { status: outcome, decidedAt: new Date() },
    });
    if (outcome === "OVERTURNED") await assertNotBanned(tx, a.userId);
    if (outcome === "OVERTURNED")
      await tx.profile.updateMany({
        where: { userId: a.userId, status: "SUSPENDED" },
        data: { status: "ACTIVE" },
      });
    await audit(tx, {
      actorId: staffId,
      action: `appeal.${outcome.toLowerCase()}`,
      targetType: "appeal",
      targetId: appealId,
    });
  });
}

export async function submitAppeal(userId: string, raw: unknown) {
  const { body, moderationActionId } = z
    .object({
      body: z.string().trim().min(20).max(2000),
      moderationActionId: z.string().optional(),
    })
    .parse(raw);
  const open = await db.appeal.count({ where: { userId, status: "OPEN" } });
  if (open >= 2) throw new AppError("LIMIT_REACHED", "You already have an open appeal");
  if (moderationActionId) {
    const a = await db.moderationAction.findUnique({ where: { id: moderationActionId } });
    if (!a || a.targetUserId !== userId) throw new AppError("NOT_FOUND", "Not found");
  }
  return db.appeal.create({
    data: { userId, body, moderationActionId: moderationActionId ?? null },
    select: { id: true },
  });
}
