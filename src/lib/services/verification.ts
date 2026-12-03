import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { storage } from "@/lib/storage";
import { verificationProvider } from "@/lib/verification/provider";
import { audit } from "@/lib/audit";
import { CONSENT_VERSION } from "./onboarding";
import { Prisma } from "@/generated/prisma/client";

export async function grantBiometricConsent(userId: string) {
  const has = await db.consent.findFirst({
    where: { userId, purpose: "BIOMETRIC_VERIFICATION", revokedAt: null },
  });
  if (!has)
    await db.consent.create({
      data: { userId, purpose: "BIOMETRIC_VERIFICATION", version: CONSENT_VERSION },
    });
}

/** Creates a provider liveness session bound to this user. */
export async function startVerification(userId: string) {
  const consent = await db.consent.findFirst({
    where: { userId, purpose: "BIOMETRIC_VERIFICATION", revokedAt: null },
  });
  if (!consent)
    throw new AppError(
      "FORBIDDEN",
      "Please review and accept the photo verification notice first.",
    );
  const pending = await db.photo.count({
    where: { ownerId: userId, status: { in: ["PENDING_REVIEW", "APPROVED"] } },
  });
  if (pending === 0) throw new AppError("VALIDATION", "Add your photos before verifying.");
  await rateLimit(`verify:${userId}`, 6, 3600);
  await db.verificationSession.updateMany({
    where: { userId, state: "CREATED" },
    data: { state: "EXPIRED" },
  });
  const provider = verificationProvider();
  const { sessionId, expiresAt } = await provider.createLivenessSession();
  const session = await db.verificationSession.create({
    data: { userId, provider: provider.name, providerSessionId: sessionId, expiresAt },
  });
  await db.eligibility.upsert({
    where: { userId },
    create: { userId, photoStatus: "PENDING" },
    update: {},
  });
  await db.eligibility.updateMany({
    where: { userId, photoStatus: { in: ["NOT_STARTED", "FAILED", "EXPIRED"] } },
    data: { photoStatus: "PENDING" },
  });
  return {
    verificationId: session.id,
    sessionId,
    provider: provider.name,
    client: await provider.clientConfig(),
    expiresAt,
  };
}

/** DEMO/TEST ONLY: record the outcome chosen in the mock liveness simulator. */
export async function simulateMockLiveness(
  userId: string,
  verificationId: string,
  outcome: "pass" | "fail",
) {
  if (env().NODE_ENV === "production" || env().VERIFICATION_PROVIDER !== "mock")
    throw new AppError("NOT_FOUND", "Not available");
  const s = await db.verificationSession.findUnique({ where: { id: verificationId } });
  if (!s || s.userId !== userId) throw new AppError("NOT_FOUND", "Verification session not found");
  if (s.state !== "CREATED") throw new AppError("CONFLICT", "This session is already complete");
  await db.verificationSession.update({
    where: { id: s.id },
    data: { outcome: { mockSimulated: outcome } },
  });
}

export type PhotoOutcome = "PASSED" | "MISMATCH" | "NEEDS_REVIEW";

/**
 * Completes verification. The server — never the client — fetches the liveness result from the
 * provider, compares the reference frame against each photo awaiting verification, and decides.
 * One-time: a session can only be completed once. Reference bytes live only in memory here.
 */
export async function completeVerification(userId: string, verificationId: string) {
  const e = env();
  const session = await db.verificationSession.findUnique({ where: { id: verificationId } });
  if (!session || session.userId !== userId)
    throw new AppError("NOT_FOUND", "Verification session not found");
  // Claim the session atomically so concurrent completions can't both run.
  const claimed = await db.verificationSession.updateMany({
    where: { id: session.id, state: "CREATED" },
    data: { state: "FAILED", completedAt: new Date() },
  });
  if (claimed.count === 0)
    throw new AppError("CONFLICT", "This verification session has already been used.");
  if (session.expiresAt.getTime() < Date.now() - 60_000 && session.provider !== "mock") {
    await db.verificationSession.update({ where: { id: session.id }, data: { state: "EXPIRED" } });
    throw new AppError("VALIDATION", "This session expired. Please try again.");
  }

  const provider = verificationProvider();
  let reference: Buffer | null = null;
  try {
    const result = await provider.getLivenessResult(session.providerSessionId);
    if (result.status === "IN_PROGRESS" || result.status === "CREATED") {
      await db.verificationSession.update({
        where: { id: session.id },
        data: { state: "CREATED", completedAt: null },
      });
      throw new AppError("CONFLICT", "The check hasn't finished yet. Please wait a moment.");
    }
    const live =
      result.status === "SUCCEEDED" && (result.confidence ?? 0) >= e.LIVENESS_CONFIDENCE_THRESHOLD;
    reference = result.referenceImage;
    if (!live || !reference) {
      await finish(
        session.id,
        userId,
        "FAILED",
        { liveness: "failed", confidence: round(result.confidence), feedback: result.feedback },
        [],
      );
      return {
        status: "FAILED" as const,
        reason: "LIVENESS" as const,
        photos: [],
        tips: result.feedback,
      };
    }

    const photos = await db.photo.findMany({
      where: {
        ownerId: userId,
        status: { in: ["PENDING_REVIEW", "APPROVED"] },
        verificationState: { not: "PASSED" },
      },
    });
    const outcomes: { photoId: string; outcome: PhotoOutcome }[] = [];
    for (const p of photos) {
      const bytes = await storage().get(p.objectKey);
      if (!bytes) continue;
      const cmp = await provider.compare(reference, bytes);
      let outcome: PhotoOutcome;
      if (cmp.faceCount === 1 && (cmp.similarity ?? 0) >= e.FACE_SIMILARITY_THRESHOLD)
        outcome = "PASSED";
      else if (cmp.faceCount === 1) outcome = "MISMATCH";
      else outcome = "NEEDS_REVIEW"; // group or non-face photo: human review, never identify others
      outcomes.push({ photoId: p.id, outcome });
      await db.photo.update({
        where: { id: p.id },
        data:
          outcome === "PASSED"
            ? { status: "APPROVED", verificationState: "PASSED", faceMatch: true }
            : outcome === "MISMATCH"
              ? { status: "REJECTED", verificationState: "FAILED", faceMatch: null }
              : {
                  status: "PENDING_REVIEW",
                  verificationState: "REVIEW_REQUIRED",
                  faceMatch: false,
                },
      });
    }
    const hasVerifiedSolo =
      (await db.photo.count({ where: { ownerId: userId, status: "APPROVED", faceMatch: true } })) >
      0;
    const status = hasVerifiedSolo
      ? "PASSED"
      : outcomes.some((o) => o.outcome === "MISMATCH")
        ? "FAILED"
        : "REVIEW_REQUIRED";
    await finish(
      session.id,
      userId,
      status,
      { liveness: "passed", confidence: round(result.confidence) },
      outcomes,
    );
    return {
      status,
      reason: hasVerifiedSolo ? null : ("NO_MATCHING_SOLO_PHOTO" as const),
      photos: outcomes,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    // Provider or storage failure mid-check: record it (no biometric data) and let the person
    // retry, instead of leaving a half-finished session and a generic server error.
    const name = err instanceof Error ? err.name : "Error";
    console.error(`[verification] ${session.id} provider error: ${name}`);
    await db.verificationSession.update({
      where: { id: session.id },
      data: { state: "FAILED", outcome: { liveness: "error", error: name } },
    });
    throw new AppError(
      "UNAVAILABLE",
      "We couldn't finish checking your photos just now. Please try again in a minute.",
    );
  } finally {
    // Drop the reference frame; nothing biometric is persisted.
    reference?.fill(0);
    reference = null;
  }
}

async function finish(
  sessionId: string,
  userId: string,
  status: "PASSED" | "FAILED" | "REVIEW_REQUIRED",
  liveness: Record<string, unknown>,
  outcomes: { photoId: string; outcome: PhotoOutcome }[],
) {
  await db.$transaction(async (tx) => {
    await tx.verificationSession.update({
      where: { id: sessionId },
      data: {
        state: status === "FAILED" && liveness.liveness === "failed" ? "FAILED" : "SUCCEEDED",
        completedAt: new Date(),
        outcome: { ...liveness, photos: outcomes } as Prisma.InputJsonValue,
      },
    });
    const current = await tx.eligibility.findUnique({ where: { userId } });
    // A previously verified member keeps PASSED while they still have a verified solo photo.
    const keep = current?.photoStatus === "PASSED" && status !== "PASSED";
    const stillVerified =
      keep &&
      (await tx.photo.count({ where: { ownerId: userId, status: "APPROVED", faceMatch: true } })) >
        0;
    await tx.eligibility.update({
      where: { userId },
      data: stillVerified
        ? {}
        : {
            photoStatus: status,
            verifiedAt: status === "PASSED" ? new Date() : (current?.verifiedAt ?? null),
          },
    });
    await audit(tx, {
      actorId: userId,
      action: "verification.completed",
      targetType: "verification_session",
      targetId: sessionId,
      metadata: { status },
    });
  });
}

function round(n: number | null) {
  return n == null ? null : Math.round(n);
}
