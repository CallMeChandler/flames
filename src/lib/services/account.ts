import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { storage } from "@/lib/storage";
import { invalidateDoubleDates } from "./double-dates";

export async function setAccountPaused(userId: string, paused: boolean) {
  const p = await db.profile.findUnique({ where: { userId } });
  if (!p) throw new AppError("NOT_FOUND", "Profile not found");
  if (p.status === "SUSPENDED" || p.status === "DELETED")
    throw new AppError("FORBIDDEN", "Not available");
  if (!p.onboardingCompletedAt) throw new AppError("VALIDATION", "Finish setting up first");
  await db.profile.update({ where: { userId }, data: { status: paused ? "PAUSED" : "ACTIVE" } });
}

export const modeSettingsSchema = z.object({
  mode: z.enum(["SPARK", "CIRCLE", "HANGOUTS"]),
  enabled: z.boolean().optional(),
  paused: z.boolean().optional(),
  incognito: z.boolean().optional(),
});

export async function updateModeSettings(userId: string, raw: unknown) {
  const input = modeSettingsSchema.parse(raw);
  const profile = await db.profile.findUnique({ where: { userId } });
  if (!profile) throw new AppError("NOT_FOUND", "Profile not found");
  if (input.mode === "SPARK" && input.enabled && !profile.gender)
    throw new AppError("VALIDATION", "Add your gender to use Spark");
  await db.$transaction(async (tx) => {
    await tx.modePreference.upsert({
      where: { userId_mode: { userId, mode: input.mode } },
      create: {
        userId,
        mode: input.mode,
        enabled: input.enabled ?? false,
        paused: input.paused ?? false,
        visibility: input.incognito ? "INCOGNITO" : "VISIBLE",
        seekingGenders: [],
      },
      update: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.paused !== undefined ? { paused: input.paused } : {}),
        ...(input.incognito !== undefined
          ? { visibility: input.incognito ? "INCOGNITO" : "VISIBLE" }
          : {}),
      },
    });
    if (input.mode === "SPARK" && input.enabled === false) {
      await tx.crush.updateMany({
        where: { actorId: userId, status: "ACTIVE" },
        data: { status: "REMOVED" },
      });
      await tx.like.updateMany({
        where: { senderId: userId, status: "PENDING" },
        data: { status: "WITHDRAWN" },
      });
    }
  });
}

export async function listConsents(userId: string) {
  return db.consent.findMany({
    where: { userId },
    orderBy: { grantedAt: "desc" },
    select: { id: true, purpose: true, version: true, grantedAt: true, revokedAt: true },
  });
}

export async function revokeConsent(userId: string, purpose: string) {
  const p = z
    .enum(["LIFESTYLE_MATCHING", "BIOMETRIC_VERIFICATION", "PUSH_NOTIFICATIONS"])
    .parse(purpose);
  await db.$transaction(async (tx) => {
    await tx.consent.updateMany({
      where: { userId, purpose: p, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (p === "LIFESTYLE_MATCHING")
      await tx.lifestylePreference.updateMany({
        where: { userId },
        data: { matchingConsent: false },
      });
    if (p === "PUSH_NOTIFICATIONS") {
      await tx.pushSubscription.deleteMany({ where: { userId } });
      await tx.notificationPreference.updateMany({
        where: { userId },
        data: { pushEnabled: false },
      });
    }
    await audit(tx, {
      actorId: userId,
      action: "consent.revoked",
      targetType: "consent",
      metadata: { purpose: p },
    });
  });
}

/** Own data only. Other people's private data (incoming crushes, their messages' metadata) excluded. */
export async function exportData(userId: string) {
  const [
    user,
    profile,
    eligibility,
    consents,
    modes,
    photos,
    prompts,
    interests,
    lifestyle,
    likes,
    crushes,
    matches,
    friends,
    messages,
    hangouts,
    reports,
    blocks,
  ] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { email: true, createdAt: true } }),
    db.profile.findUnique({ where: { userId } }),
    db.eligibility.findUnique({ where: { userId } }),
    db.consent.findMany({ where: { userId } }),
    db.modePreference.findMany({ where: { userId } }),
    db.photo.findMany({
      where: { ownerId: userId, status: { not: "REMOVED" } },
      select: { id: true, status: true, verificationState: true, createdAt: true },
    }),
    db.promptAnswer.findMany({
      where: { userId },
      include: { prompt: { select: { text: true } } },
    }),
    db.userInterest.findMany({
      where: { userId },
      include: { interest: { select: { label: true } } },
    }),
    db.lifestylePreference.findMany({ where: { userId } }),
    db.like.findMany({
      where: { senderId: userId },
      select: { id: true, status: true, comment: true, createdAt: true },
    }),
    db.crush.findMany({
      where: { actorId: userId },
      select: { id: true, status: true, createdAt: true },
    }),
    db.match.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { id: true, status: true, source: true, createdAt: true },
    }),
    db.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: { id: true, status: true, createdAt: true },
    }),
    db.message.findMany({
      where: { senderId: userId },
      select: { id: true, conversationId: true, body: true, createdAt: true, deletedAt: true },
    }),
    db.hangout.findMany({
      where: { hostId: userId },
      select: { id: true, title: true, startsAt: true, status: true },
    }),
    db.report.findMany({
      where: { reporterId: userId },
      select: { id: true, reason: true, status: true, createdAt: true },
    }),
    db.block.findMany({ where: { actorId: userId }, select: { targetId: true, createdAt: true } }),
  ]);
  await audit(db, {
    actorId: userId,
    action: "account.exported",
    targetType: "user",
    targetId: userId,
  });
  return {
    exportedAt: new Date().toISOString(),
    note: "This export contains data you provided or created. Biometric captures are not retained by FLAMES and are therefore not included.",
    account: user,
    profile,
    eligibility,
    consents,
    modes,
    photos,
    prompts: prompts.map((p) => ({ prompt: p.prompt.text, answer: p.answer })),
    interests: interests.map((i) => i.interest.label),
    lifestyle,
    likesSent: likes,
    crushesSent: crushes,
    matches,
    friendships: friends,
    messagesSent: messages,
    hangoutsHosted: hangouts,
    reportsMade: reports,
    blocks,
  };
}

/**
 * Permanent deletion. Media objects are deleted from storage, authored message text is erased,
 * then the identity row cascades through all personal data. Reports keep their evidence
 * snapshot under the moderation retention policy (see docs/DECISIONS.md).
 */
export async function deleteAccount(userId: string, confirm: string) {
  if (confirm !== "DELETE") throw new AppError("VALIDATION", 'Type "DELETE" to confirm');
  const photos = await db.photo.findMany({
    where: { ownerId: userId },
    select: { objectKey: true },
  });
  const attachments = await db.attachment.findMany({
    where: { uploaderId: userId },
    select: { objectKey: true },
  });
  for (const k of [...photos, ...attachments])
    await storage()
      .delete(k.objectKey)
      .catch(() => {});
  const mediaAfter: string[] = [];
  await db.$transaction(async (tx) => {
    await invalidateDoubleDates(tx, { userId });
    await tx.message.updateMany({
      where: { senderId: userId },
      data: { body: "", deletedAt: new Date() },
    });
    // Conversations that exist only because of this person (1:1 chats, hangouts they host, circles
    // they created) are removed explicitly and in order, so cascades never race each other.
    const owned = await tx.conversation.findMany({
      where: {
        OR: [
          { match: { OR: [{ userLowId: userId }, { userHighId: userId }] } },
          { friendship: { OR: [{ userLowId: userId }, { userHighId: userId }] } },
          { hangout: { hostId: userId } },
          { circle: { createdById: userId } },
        ],
      },
      select: { id: true },
    });
    const ids = owned.map((c) => c.id);
    if (ids.length) {
      // Other people's images in conversations that are being removed go too (rows cascade;
      // storage objects must be deleted explicitly).
      const shared = await tx.attachment.findMany({
        where: { conversationId: { in: ids } },
        select: { objectKey: true },
      });
      mediaAfter.push(...shared.map((a) => a.objectKey));
      await tx.message.updateMany({
        where: { conversationId: { in: ids } },
        data: { replyToId: null },
      });
      await tx.message.deleteMany({ where: { conversationId: { in: ids } } });
      await tx.conversation.deleteMany({ where: { id: { in: ids } } });
    }
    await audit(tx, {
      actorId: null,
      action: "account.deleted",
      targetType: "user",
      targetId: userId,
    });
    await tx.user.delete({ where: { id: userId } });
  });
  for (const k of mediaAfter)
    await storage()
      .delete(k)
      .catch(() => {});
}
