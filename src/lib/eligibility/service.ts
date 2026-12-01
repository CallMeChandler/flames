import "server-only";
import { db, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { isAdult } from "./rules";

/**
 * Age & campus eligibility. Production has NO approved automatic process yet (see
 * docs/DECISIONS.md): `manual_review` leaves both states PENDING for staff, and the launch gate
 * keeps discovery closed until the owner approves a reliable process.
 *
 * `dev_self_declaration` is a LOCAL DEVELOPMENT SUBSTITUTE that approves self-declared adults.
 * It is rejected by env validation in production.
 */
export async function evaluateEligibility(tx: Tx, userId: string, dob: Date) {
  const e = env();
  const adult = isAdult(dob);
  const existing = await tx.eligibility.findUnique({ where: { userId } });
  if (!adult) {
    await tx.eligibility.upsert({
      where: { userId },
      create: {
        userId,
        ageStatus: "DENIED",
        ageMethod: "SELF_DECLARED_UNDERAGE",
        campusStatus: "NOT_STARTED",
      },
      update: { ageStatus: "DENIED", ageMethod: "SELF_DECLARED_UNDERAGE" },
    });
    await audit(tx, {
      actorId: null,
      action: "eligibility.age_denied",
      targetType: "user",
      targetId: userId,
      metadata: { method: "self_declared_underage" },
    });
    return;
  }
  if (existing && existing.ageStatus !== "NOT_STARTED") return; // decisions are not re-run by edits
  const dev = e.ELIGIBILITY_PROVIDER === "dev_self_declaration" && e.NODE_ENV !== "production";
  const state = dev ? "APPROVED" : "PENDING";
  const method = dev ? "DEV_SELF_DECLARATION" : "AWAITING_MANUAL_REVIEW";
  await tx.eligibility.upsert({
    where: { userId },
    create: {
      userId,
      ageStatus: state,
      ageMethod: method,
      campusStatus: state,
      campusMethod: method,
    },
    update: { ageStatus: state, ageMethod: method, campusStatus: state, campusMethod: method },
  });
  await audit(tx, {
    actorId: null,
    action: "eligibility.evaluated",
    targetType: "user",
    targetId: userId,
    metadata: { method, state },
  });
}

export async function staffDecideEligibility(
  staffId: string,
  userId: string,
  field: "age" | "campus",
  decision: "APPROVED" | "DENIED",
  reasonCode: string,
) {
  return db.$transaction(async (tx) => {
    const data =
      field === "age"
        ? { ageStatus: decision, ageMethod: "MANUAL_REVIEW" }
        : { campusStatus: decision, campusMethod: "MANUAL_REVIEW" };
    await tx.eligibility.update({ where: { userId }, data });
    await tx.moderationAction.create({
      data: {
        moderatorId: staffId,
        targetUserId: userId,
        action: `eligibility.${field}.${decision.toLowerCase()}`,
        reasonCode,
      },
    });
    await audit(tx, {
      actorId: staffId,
      action: `eligibility.${field}.${decision.toLowerCase()}`,
      targetType: "user",
      targetId: userId,
      metadata: { reasonCode },
    });
  });
}
