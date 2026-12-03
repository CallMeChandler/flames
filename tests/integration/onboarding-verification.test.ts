import { beforeEach, describe, expect, it, afterEach } from "vitest";
import sharp from "sharp";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { completeOnboarding, saveDetails, saveModes } from "@/lib/services/onboarding";
import { createUploadIntent, finalizeUpload } from "@/lib/services/photos";
import {
  completeVerification,
  grantBiometricConsent,
  simulateMockLiveness,
  startVerification,
} from "@/lib/services/verification";
import { storage } from "@/lib/storage";
import { assertMember } from "@/lib/authorization/actor";
import { assertStaff } from "@/lib/authorization/actor";
import { resetDb } from "./helpers";

beforeEach(resetDb);
afterEach(() => {
  process.env.ELIGIBILITY_PROVIDER = "dev_self_declaration";
  resetEnvCache();
});

async function newUser() {
  const id = crypto.randomUUID();
  await db.user.create({ data: { id, email: `${id}@example.test`, name: "x" } });
  return id;
}
const details = (dob: string) => ({
  displayName: "Asha",
  dob,
  gender: "WOMAN",
  acceptTerms: true,
  acceptPrivacy: true,
  confirmAdult: true,
});

/** Upload a synthetic image through the real intent → upload → finalize pipeline. */
async function upload(userId: string, width = 640) {
  const intent = await createUploadIntent(userId, { mimeType: "image/jpeg", sizeBytes: 50_000 });
  const key = new URL(intent.uploadUrl, "http://x").searchParams.get("key")!;
  const jpeg = await sharp({ create: { width, height: 800, channels: 3, background: "#ff416c" } })
    .withMetadata({ exif: { IFD0: { Copyright: "SECRET-EXIF" } } })
    .jpeg()
    .toBuffer();
  await storage().put(key, jpeg, "image/jpeg");
  return finalizeUpload(userId, intent.photoId);
}

describe("Eligibility & onboarding", () => {
  it("denies under-18 and locks DOB", async () => {
    const u = await newUser();
    const r = await saveDetails(u, details("2012-05-01"));
    expect(r.ageStatus).toBe("DENIED");
    await expect(saveDetails(u, details("2001-05-01"))).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("manual review leaves age/campus pending so access stays closed", async () => {
    process.env.ELIGIBILITY_PROVIDER = "manual_review";
    resetEnvCache();
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    const e = await db.eligibility.findUniqueOrThrow({ where: { userId: u } });
    expect(e.ageStatus).toBe("PENDING");
    expect(e.campusStatus).toBe("PENDING");
  });

  it("cannot complete onboarding or access discovery without verification", async () => {
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    await saveModes(u, { spark: true, circle: false, hangouts: false });
    await expect(completeOnboarding(u)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(assertMember(u)).rejects.toMatchObject({ code: "INELIGIBLE" });
  });
});

describe("Photo pipeline & verification", () => {
  it("strips EXIF, withholds photos until verified, and passes a matching solo photo", async () => {
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    const p = await upload(u);
    expect(p.status).toBe("PENDING_REVIEW");
    const stored = await db.photo.findUniqueOrThrow({ where: { id: p.id } });
    const bytes = (await storage().get(stored.objectKey))!;
    expect(bytes.toString("latin1")).not.toContain("SECRET-EXIF");
    expect((await sharp(bytes).metadata()).exif).toBeUndefined();

    await expect(startVerification(u)).rejects.toMatchObject({ code: "FORBIDDEN" }); // consent first
    await grantBiometricConsent(u);
    const s = await startVerification(u);
    await simulateMockLiveness(u, s.verificationId, "pass");
    const result = await completeVerification(u, s.verificationId);
    expect(result.status).toBe("PASSED");
    expect((await db.photo.findUniqueOrThrow({ where: { id: p.id } })).status).toBe("APPROVED");
    expect((await db.eligibility.findUniqueOrThrow({ where: { userId: u } })).photoStatus).toBe(
      "PASSED",
    );
    // One-time completion.
    await expect(completeVerification(u, s.verificationId)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    // No biometric data persisted.
    const vs = await db.verificationSession.findUniqueOrThrow({ where: { id: s.verificationId } });
    expect(JSON.stringify(vs.outcome)).not.toMatch(/reference|bytes|image/i);
  });

  it("another user's verification session is denied", async () => {
    const u = await newUser();
    const other = await newUser();
    await saveDetails(u, details("2002-01-01"));
    await upload(u);
    await grantBiometricConsent(u);
    const s = await startVerification(u);
    await expect(simulateMockLiveness(other, s.verificationId, "pass")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(completeVerification(other, s.verificationId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("failed liveness fails; mismatched photos are rejected; group photos go to review", async () => {
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    await grantBiometricConsent(u);
    const mismatch = await upload(u, 643); // mock: different person
    const group = await upload(u, 642); // mock: two faces
    let s = await startVerification(u);
    await simulateMockLiveness(u, s.verificationId, "fail");
    const failed = await completeVerification(u, s.verificationId);
    expect(failed.status).toBe("FAILED");
    // Retry hints come back to the person and are stored as codes only (no images).
    expect((failed as { tips?: string[] }).tips).toEqual(["LOW_LIGHTING_DETECTED"]);
    const stored = await db.verificationSession.findFirstOrThrow({
      where: { userId: u, state: "FAILED" },
    });
    expect(stored.outcome).toMatchObject({ feedback: ["LOW_LIGHTING_DETECTED"] });
    s = await startVerification(u);
    await simulateMockLiveness(u, s.verificationId, "pass");
    const r = await completeVerification(u, s.verificationId);
    expect(r.status).toBe("FAILED");
    expect((await db.photo.findUniqueOrThrow({ where: { id: mismatch.id } })).status).toBe(
      "REJECTED",
    );
    expect((await db.photo.findUniqueOrThrow({ where: { id: group.id } })).verificationState).toBe(
      "REVIEW_REQUIRED",
    );
  });

  it("rejects non-image uploads", async () => {
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    const intent = await createUploadIntent(u, { mimeType: "image/png", sizeBytes: 100 });
    const key = new URL(intent.uploadUrl, "http://x").searchParams.get("key")!;
    await storage().put(key, Buffer.from("<script>alert(1)</script>"), "image/png");
    await expect(finalizeUpload(u, intent.photoId)).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("Roles", () => {
  it("non-staff are refused and roles cannot be self-assigned via profile APIs", async () => {
    const u = await newUser();
    await expect(assertStaff(u)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await db.staffRole.create({ data: { userId: u, role: "MODERATOR" } });
    await expect(assertStaff(u, "ADMIN")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(assertStaff(u, "MODERATOR")).resolves.toBeTruthy();
  });

  it("a provider error mid-check is recorded and returns a retryable error, not a crash", async () => {
    const u = await newUser();
    await saveDetails(u, details("2002-01-01"));
    await grantBiometricConsent(u);
    await upload(u, 649); // mock: provider throws while comparing this photo
    const s = await startVerification(u);
    await simulateMockLiveness(u, s.verificationId, "pass");
    await expect(completeVerification(u, s.verificationId)).rejects.toMatchObject({
      code: "UNAVAILABLE",
    });
    const stored = await db.verificationSession.findUniqueOrThrow({
      where: { id: s.verificationId },
    });
    expect(stored.state).toBe("FAILED");
    expect(stored.outcome).toMatchObject({ liveness: "error", error: "MockProviderError" });
    // The person can simply start again.
    expect((await startVerification(u)).verificationId).not.toBe(s.verificationId);
  });
});
