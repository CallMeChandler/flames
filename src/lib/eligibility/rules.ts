/** Pure eligibility rules. No I/O so they can be unit tested exhaustively. */

export const CAMPUS_TZ = "Asia/Kolkata";
export const MIN_AGE = 18;

export function ageOn(dob: Date, now: Date = new Date()): number {
  // Compare calendar dates in UTC (DOB is stored as a DATE).
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

export function isAdult(dob: Date, now: Date = new Date()) {
  return ageOn(dob, now) >= MIN_AGE;
}

export type EligibilitySnapshot = {
  profileStatus: "DRAFT" | "ACTIVE" | "PAUSED" | "SUSPENDED" | "DELETED";
  onboardingCompleted: boolean;
  ageStatus: "NOT_STARTED" | "PENDING" | "APPROVED" | "DENIED";
  campusStatus: "NOT_STARTED" | "PENDING" | "APPROVED" | "DENIED";
  photoStatus: "NOT_STARTED" | "PENDING" | "PASSED" | "FAILED" | "REVIEW_REQUIRED" | "EXPIRED";
  dob: Date;
  launchGateOpen: boolean;
};

export type AccessDecision =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "ONBOARDING_INCOMPLETE"
        | "UNDERAGE"
        | "AGE_PENDING"
        | "AGE_DENIED"
        | "CAMPUS_PENDING"
        | "CAMPUS_DENIED"
        | "PHOTO_UNVERIFIED"
        | "ACCOUNT_PAUSED"
        | "ACCOUNT_SUSPENDED"
        | "ACCOUNT_DELETED"
        | "LAUNCH_GATE_CLOSED";
    };

/**
 * Whether a member may use discovery, messaging and other community features — and be shown
 * to others. Every check must pass; order determines which reason the user sees first.
 */
export function communityAccess(s: EligibilitySnapshot, now: Date = new Date()): AccessDecision {
  if (s.profileStatus === "DELETED") return { ok: false, reason: "ACCOUNT_DELETED" };
  if (s.profileStatus === "SUSPENDED") return { ok: false, reason: "ACCOUNT_SUSPENDED" };
  if (!isAdult(s.dob, now)) return { ok: false, reason: "UNDERAGE" };
  if (s.ageStatus === "DENIED") return { ok: false, reason: "AGE_DENIED" };
  if (s.campusStatus === "DENIED") return { ok: false, reason: "CAMPUS_DENIED" };
  if (!s.onboardingCompleted || s.profileStatus === "DRAFT")
    return { ok: false, reason: "ONBOARDING_INCOMPLETE" };
  if (s.ageStatus !== "APPROVED") return { ok: false, reason: "AGE_PENDING" };
  if (s.campusStatus !== "APPROVED") return { ok: false, reason: "CAMPUS_PENDING" };
  if (s.photoStatus !== "PASSED") return { ok: false, reason: "PHOTO_UNVERIFIED" };
  if (!s.launchGateOpen) return { ok: false, reason: "LAUNCH_GATE_CLOSED" };
  if (s.profileStatus === "PAUSED") return { ok: false, reason: "ACCOUNT_PAUSED" };
  return { ok: true };
}

export const ACCESS_MESSAGES: Record<Exclude<AccessDecision, { ok: true }>["reason"], string> = {
  ONBOARDING_INCOMPLETE: "Finish setting up your profile to continue.",
  UNDERAGE: "FLAMES is only for adults aged 18 and over.",
  AGE_PENDING: "Your age eligibility is still being reviewed.",
  AGE_DENIED: "We couldn't confirm age eligibility for this account.",
  CAMPUS_PENDING: "Your campus eligibility is still being reviewed.",
  CAMPUS_DENIED: "We couldn't confirm campus eligibility for this account.",
  PHOTO_UNVERIFIED: "Complete photo verification to continue.",
  ACCOUNT_PAUSED: "Your account is paused. Resume it in Settings to continue.",
  ACCOUNT_SUSPENDED: "This account is suspended. You can submit an appeal from Settings.",
  ACCOUNT_DELETED: "This account has been deleted.",
  LAUNCH_GATE_CLOSED: "FLAMES isn't open yet. We'll let you know when access begins.",
};

/** Campus-local calendar day (YYYY-MM-DD), used for Daily Spark idempotency. */
export function campusDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CAMPUS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
