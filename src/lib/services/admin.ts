import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { staffDecideEligibility } from "@/lib/eligibility/service";

/** Report queue. Moderators see the report, reporter-selected evidence and the reported item only. */
export async function reportQueue(
  staffId: string,
  status: "OPEN" | "IN_REVIEW" | "ACTIONED" | "DISMISSED" = "OPEN",
) {
  const rows = await db.report.findMany({
    where: { status },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  await audit(db, {
    actorId: staffId,
    action: "admin.view_report_queue",
    targetType: "report",
    metadata: { status, count: rows.length },
  });
  return rows.map((r) => ({
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    targetUserId: r.targetUserId,
    reason: r.reason,
    details: r.details,
    evidence: r.evidence,
    status: r.status,
    createdAt: r.createdAt,
  }));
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
  ]),
  reasonCode: z.string().min(2).max(40),
  notes: z.string().max(1000).optional(),
  contentId: z.string().optional(),
});

export async function takeAction(staffId: string, raw: unknown) {
  const input = actionSchema.parse(raw);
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
          data: { deletedAt: new Date(), body: "" },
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
  mapX: z.number().int().min(0).max(1000),
  mapY: z.number().int().min(0).max(1000),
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
