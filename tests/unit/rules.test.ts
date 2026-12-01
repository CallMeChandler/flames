import { describe, expect, it } from "vitest";
import {
  ageOn,
  campusDay,
  communityAccess,
  isAdult,
  type EligibilitySnapshot,
} from "@/lib/eligibility/rules";

const base: EligibilitySnapshot = {
  profileStatus: "ACTIVE",
  onboardingCompleted: true,
  ageStatus: "APPROVED",
  campusStatus: "APPROVED",
  photoStatus: "PASSED",
  dob: new Date("2003-06-15T00:00:00Z"),
  launchGateOpen: true,
};

describe("age", () => {
  it("computes age on birthday boundaries", () => {
    const dob = new Date("2008-03-10T00:00:00Z");
    expect(ageOn(dob, new Date("2026-03-09T12:00:00Z"))).toBe(17);
    expect(ageOn(dob, new Date("2026-03-10T00:00:00Z"))).toBe(18);
    expect(isAdult(dob, new Date("2026-03-09T23:59:59Z"))).toBe(false);
  });
  it("campus day uses Asia/Kolkata", () => {
    expect(campusDay(new Date("2026-12-01T19:00:00Z"))).toBe("2026-12-02");
  });
});

describe("communityAccess", () => {
  it("allows only when every check passes", () => {
    expect(communityAccess(base)).toEqual({ ok: true });
  });
  it.each([
    [{ photoStatus: "PENDING" }, "PHOTO_UNVERIFIED"],
    [{ photoStatus: "REVIEW_REQUIRED" }, "PHOTO_UNVERIFIED"],
    [{ ageStatus: "PENDING" }, "AGE_PENDING"],
    [{ ageStatus: "DENIED" }, "AGE_DENIED"],
    [{ campusStatus: "PENDING" }, "CAMPUS_PENDING"],
    [{ onboardingCompleted: false }, "ONBOARDING_INCOMPLETE"],
    [{ profileStatus: "SUSPENDED" }, "ACCOUNT_SUSPENDED"],
    [{ profileStatus: "PAUSED" }, "ACCOUNT_PAUSED"],
    [{ launchGateOpen: false }, "LAUNCH_GATE_CLOSED"],
    [{ dob: new Date(Date.now() - 10 * 365 * 86400_000) }, "UNDERAGE"],
  ] as const)("%o → %s", (patch, reason) => {
    expect(communityAccess({ ...base, ...(patch as Partial<EligibilitySnapshot>) })).toEqual({
      ok: false,
      reason,
    });
  });
  it("DOB self-report alone never grants access", () => {
    expect(
      communityAccess({ ...base, ageStatus: "NOT_STARTED", campusStatus: "NOT_STARTED" }).ok,
    ).toBe(false);
  });
});
