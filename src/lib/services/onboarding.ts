import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { evaluateEligibility } from "@/lib/eligibility/service";
import { env } from "@/lib/env";
import {
  GENDERS,
  INTERESTS_MAX,
  INTERESTS_MIN,
  INTENTIONS,
  LIFESTYLE_CATEGORIES,
  LIFESTYLE_OPTIONS,
  PHOTO_MIN,
  PROMPT_ANSWER_MAX,
  PROMPTS_REQUIRED,
  type OnboardingStep,
} from "@/lib/validation/domain";
import { Prisma } from "@/generated/prisma/client";

export const CONSENT_VERSION = "2026-12-v1";

const name = z
  .string()
  .trim()
  .min(1, "Enter your first name")
  .max(30)
  .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, "Use letters only");

export const detailsSchema = z.object({
  displayName: name,
  dob: z.iso.date(),
  pronouns: z.string().trim().max(30).optional().nullable(),
  gender: z.enum(GENDERS).optional().nullable(),
  genderSelfDescription: z.string().trim().max(40).optional().nullable(),
  course: z.string().trim().max(60).optional().nullable(),
  branch: z.string().trim().max(60).optional().nullable(),
  graduationYear: z.number().int().min(2000).max(2040).optional().nullable(),
  acceptTerms: z.literal(true, { error: "Please accept the terms to continue" }),
  acceptPrivacy: z.literal(true, { error: "Please accept the privacy notice to continue" }),
  confirmAdult: z.literal(true, { error: "You must confirm you're 18 or older" }),
});

export async function saveDetails(userId: string, raw: unknown) {
  const input = detailsSchema.parse(raw);
  const dob = new Date(`${input.dob}T00:00:00Z`);
  if (Number.isNaN(dob.getTime()) || dob.getUTCFullYear() < 1940)
    throw new AppError("VALIDATION", "Enter a valid date of birth");
  return db.$transaction(async (tx) => {
    const existing = await tx.profile.findUnique({ where: { userId } });
    if (existing && existing.dob.getTime() !== dob.getTime())
      throw new AppError(
        "VALIDATION",
        "Date of birth can't be changed after it's set. Contact support if it's wrong.",
      );
    const data = {
      displayName: input.displayName,
      pronouns: input.pronouns || null,
      gender: input.gender ?? null,
      genderSelfDescription:
        input.gender === "SELF_DESCRIBED" ? input.genderSelfDescription || null : null,
      course: input.course || null,
      branch: input.branch || null,
      graduationYear: input.graduationYear ?? null,
    };
    await tx.profile.upsert({
      where: { userId },
      create: { userId, dob, ...data, onboardingStep: "modes" },
      update: {
        ...data,
        onboardingStep: existing?.onboardingCompletedAt ? existing.onboardingStep : "modes",
      },
    });
    await tx.user.update({ where: { id: userId }, data: { name: input.displayName } });
    for (const purpose of ["TERMS", "PRIVACY", "AGE_DECLARATION"] as const) {
      const has = await tx.consent.findFirst({
        where: { userId, purpose, version: CONSENT_VERSION, revokedAt: null },
      });
      if (!has) await tx.consent.create({ data: { userId, purpose, version: CONSENT_VERSION } });
    }
    await evaluateEligibility(tx, userId, dob);
    const elig = await tx.eligibility.findUnique({ where: { userId } });
    return { ageStatus: elig?.ageStatus ?? "NOT_STARTED" };
  });
}

export const modesSchema = z
  .object({ spark: z.boolean(), circle: z.boolean(), hangouts: z.boolean() })
  .refine((m) => m.spark || m.circle || m.hangouts, "Choose at least one mode");

export async function saveModes(userId: string, raw: unknown) {
  const input = modesSchema.parse(raw);
  const profile = await requireProfile(userId);
  if (input.spark && !profile.gender)
    throw new AppError("VALIDATION", "Add your gender in your details to use Spark");
  await db.$transaction(async (tx) => {
    const entries = [
      ["SPARK", input.spark],
      ["CIRCLE", input.circle],
      ["HANGOUTS", input.hangouts],
    ] as const;
    for (const [mode, enabled] of entries) {
      await tx.modePreference.upsert({
        where: { userId_mode: { userId, mode } },
        create: { userId, mode, enabled, seekingGenders: mode === "SPARK" ? [] : [] },
        update: { enabled },
      });
    }
    // Turning dating off withdraws pending dating interest so nothing lingers.
    if (!input.spark) {
      await tx.crush.updateMany({
        where: { actorId: userId, status: "ACTIVE" },
        data: { status: "REMOVED" },
      });
      await tx.like.updateMany({
        where: { senderId: userId, status: "PENDING" },
        data: { status: "WITHDRAWN" },
      });
    }
    await advance(tx, userId, "photos");
  });
}

export const promptsSchema = z.object({
  answers: z
    .array(
      z.object({
        promptId: z.string().min(1),
        answer: z.string().trim().min(2).max(PROMPT_ANSWER_MAX),
      }),
    )
    .length(PROMPTS_REQUIRED, `Answer exactly ${PROMPTS_REQUIRED} prompts`)
    .refine((a) => new Set(a.map((x) => x.promptId)).size === a.length, "Choose different prompts"),
});

export async function savePrompts(userId: string, raw: unknown) {
  const { answers } = promptsSchema.parse(raw);
  await requireProfile(userId);
  const defs = await db.promptDefinition.findMany({
    where: { id: { in: answers.map((a) => a.promptId) }, active: true },
  });
  if (defs.length !== answers.length) throw new AppError("VALIDATION", "Unknown prompt");
  await db.$transaction(async (tx) => {
    await tx.promptAnswer.deleteMany({
      where: { userId, promptId: { notIn: answers.map((a) => a.promptId) } },
    });
    for (const [i, a] of answers.entries()) {
      await tx.promptAnswer.upsert({
        where: { userId_promptId: { userId, promptId: a.promptId } },
        create: { userId, promptId: a.promptId, answer: a.answer, sortOrder: i },
        update: { answer: a.answer, sortOrder: i },
      });
    }
    await advance(tx, userId, "interests");
  });
}

export const interestsSchema = z.object({
  slugs: z
    .array(z.string().min(1).max(40))
    .min(INTERESTS_MIN, `Pick at least ${INTERESTS_MIN}`)
    .max(INTERESTS_MAX),
  hotspotIds: z.array(z.string()).max(5).default([]),
});

export async function saveInterests(userId: string, raw: unknown) {
  const input = interestsSchema.parse(raw);
  await requireProfile(userId);
  const interests = await db.interest.findMany({ where: { slug: { in: input.slugs } } });
  if (interests.length !== new Set(input.slugs).size)
    throw new AppError("VALIDATION", "Unknown interest");
  const hotspots = await db.hotspot.findMany({
    where: { id: { in: input.hotspotIds }, active: true },
  });
  await db.$transaction(async (tx) => {
    await tx.userInterest.deleteMany({ where: { userId } });
    await tx.userInterest.createMany({
      data: interests.map((i) => ({ userId, interestId: i.id })),
    });
    await tx.profileHotspot.deleteMany({ where: { userId } });
    await tx.profileHotspot.createMany({
      data: hotspots.map((h) => ({ userId, hotspotId: h.id })),
    });
    await advance(tx, userId, "lifestyle");
  });
}

export const lifestyleSchema = z.object({
  entries: z
    .array(
      z.object({
        category: z.enum(LIFESTYLE_CATEGORIES),
        value: z.string().nullable(),
        visibility: z.enum(["PRIVATE", "MATCH_ONLY", "PUBLIC"]),
        matchingConsent: z.boolean(),
      }),
    )
    .max(LIFESTYLE_CATEGORIES.length),
});

export function cannabisEnabled() {
  return env().ENABLE_CANNABIS_PREFERENCES === true;
}

/** Lifestyle is optional and PRIVATE by default. Skipping this step stores nothing. */
export async function saveLifestyle(userId: string, raw: unknown) {
  const { entries } = lifestyleSchema.parse(raw);
  await requireProfile(userId);
  for (const e of entries) {
    if (e.category === "CANNABIS" && !cannabisEnabled())
      throw new AppError("VALIDATION", "This field isn't available");
    if (e.value !== null && !LIFESTYLE_OPTIONS[e.category].options.some((o) => o.value === e.value))
      throw new AppError("VALIDATION", `Invalid value for ${e.category.toLowerCase()}`);
    if (e.visibility === "PRIVATE" && e.matchingConsent)
      throw new AppError("VALIDATION", "Private fields can't be used for matching");
  }
  await db.$transaction(async (tx) => {
    for (const e of entries) {
      if (e.value === null) {
        await tx.lifestylePreference.deleteMany({ where: { userId, category: e.category } });
        continue;
      }
      await tx.lifestylePreference.upsert({
        where: { userId_category: { userId, category: e.category } },
        create: { userId, ...e },
        update: { value: e.value, visibility: e.visibility, matchingConsent: e.matchingConsent },
      });
    }
    if (entries.some((e) => e.matchingConsent)) {
      const has = await tx.consent.findFirst({
        where: { userId, purpose: "LIFESTYLE_MATCHING", revokedAt: null },
      });
      if (!has)
        await tx.consent.create({
          data: { userId, purpose: "LIFESTYLE_MATCHING", version: CONSENT_VERSION },
        });
    }
    await advance(tx, userId, "preferences");
  });
}

const dealbreaker = z.object({
  category: z.enum(LIFESTYLE_CATEGORIES),
  exclude: z.array(z.string()).min(1).max(4),
});
export const preferencesSchema = z.object({
  mode: z.enum(["SPARK", "CIRCLE"]),
  seekingGenders: z.array(z.enum(GENDERS)).max(4).default([]),
  ageMin: z.number().int().min(18).max(99),
  ageMax: z.number().int().min(18).max(99),
  intention: z
    .enum(INTENTIONS.map((i) => i.value) as [string, ...string[]])
    .nullable()
    .optional(),
  dealbreakers: z.array(dealbreaker).max(6).default([]),
  dealbreakerUnknown: z.enum(["INCLUDE", "EXCLUDE"]).default("INCLUDE"),
});

export async function savePreferences(userId: string, raw: unknown) {
  const input = preferencesSchema.parse(raw);
  if (input.ageMax < input.ageMin)
    throw new AppError("VALIDATION", "Maximum age must be at least the minimum");
  if (input.mode === "SPARK" && input.seekingGenders.length === 0)
    throw new AppError("VALIDATION", "Choose who you'd like to meet");
  for (const d of input.dealbreakers) {
    if (d.category === "CANNABIS" && !cannabisEnabled())
      throw new AppError("VALIDATION", "This field isn't available");
    const valid = LIFESTYLE_OPTIONS[d.category].options.map((o) => o.value);
    if (d.exclude.some((v) => !valid.includes(v)))
      throw new AppError("VALIDATION", "Invalid dealbreaker value");
  }
  await requireProfile(userId);
  await db.$transaction(async (tx) => {
    await tx.modePreference.upsert({
      where: { userId_mode: { userId, mode: input.mode } },
      create: {
        userId,
        mode: input.mode,
        enabled: false,
        seekingGenders: input.seekingGenders,
        ageMin: input.ageMin,
        ageMax: input.ageMax,
        intention: input.intention ?? null,
        dealbreakers: input.dealbreakers as Prisma.InputJsonValue,
        dealbreakerUnknown: input.dealbreakerUnknown,
      },
      update: {
        seekingGenders: input.seekingGenders,
        ageMin: input.ageMin,
        ageMax: input.ageMax,
        intention: input.intention ?? null,
        dealbreakers: input.dealbreakers as Prisma.InputJsonValue,
        dealbreakerUnknown: input.dealbreakerUnknown,
      },
    });
    await advance(tx, userId, "privacy");
  });
}

export const privacySchema = z.object({
  sparkIncognito: z.boolean().default(false),
  circleIncognito: z.boolean().default(false),
  readReceipts: z.boolean().default(true),
});

export async function savePrivacy(userId: string, raw: unknown) {
  const input = privacySchema.parse(raw);
  await requireProfile(userId);
  await db.$transaction(async (tx) => {
    await tx.modePreference.updateMany({
      where: { userId, mode: "SPARK" },
      data: { visibility: input.sparkIncognito ? "INCOGNITO" : "VISIBLE" },
    });
    await tx.modePreference.updateMany({
      where: { userId, mode: "CIRCLE" },
      data: { visibility: input.circleIncognito ? "INCOGNITO" : "VISIBLE" },
    });
    await tx.conversationMember.updateMany({
      where: { userId },
      data: { readReceipts: input.readReceipts },
    });
    await tx.notificationPreference.upsert({ where: { userId }, create: { userId }, update: {} });
  });
}

export type CompletionCheck = { step: OnboardingStep; ok: boolean; message: string }[];

/** Server-side gate for publishing a profile. Every requirement is re-checked here. */
export async function onboardingChecklist(userId: string): Promise<CompletionCheck> {
  const [profile, modes, photos, prompts, interests, elig] = await Promise.all([
    db.profile.findUnique({ where: { userId } }),
    db.modePreference.findMany({ where: { userId, enabled: true } }),
    db.photo.findMany({ where: { ownerId: userId, status: "APPROVED" } }),
    db.promptAnswer.count({ where: { userId } }),
    db.userInterest.count({ where: { userId } }),
    db.eligibility.findUnique({ where: { userId } }),
  ]);
  const spark = modes.find((m) => m.mode === "SPARK");
  return [
    { step: "details", ok: !!profile, message: "Add your basic details" },
    { step: "modes", ok: modes.length > 0, message: "Choose at least one mode" },
    {
      step: "photos",
      ok: photos.length >= PHOTO_MIN,
      message: `Add at least ${PHOTO_MIN} approved photos`,
    },
    {
      step: "verify",
      ok: elig?.photoStatus === "PASSED" && photos.some((p) => p.faceMatch === true),
      message: "Complete photo verification with at least one clear solo photo",
    },
    {
      step: "prompts",
      ok: prompts >= PROMPTS_REQUIRED,
      message: `Answer ${PROMPTS_REQUIRED} prompts`,
    },
    {
      step: "interests",
      ok: interests >= INTERESTS_MIN,
      message: `Pick at least ${INTERESTS_MIN} interests`,
    },
    {
      step: "preferences",
      ok: !spark || spark.seekingGenders.length > 0,
      message: "Set who you'd like to meet in Spark",
    },
  ];
}

export async function completeOnboarding(userId: string) {
  const checks = await onboardingChecklist(userId);
  const missing = checks.filter((c) => !c.ok);
  if (missing.length)
    throw new AppError("VALIDATION", missing[0]!.message, { missing: missing.map((m) => m.step) });
  await db.profile.update({
    where: { userId },
    data: {
      onboardingCompletedAt: new Date(),
      status: "ACTIVE",
      onboardingStep: "done",
      lastActiveDay: new Date(),
    },
  });
}

async function requireProfile(userId: string) {
  const p = await db.profile.findUnique({ where: { userId } });
  if (!p) throw new AppError("VALIDATION", "Add your basic details first");
  return p;
}

async function advance(tx: Prisma.TransactionClient, userId: string, step: string) {
  const p = await tx.profile.findUnique({
    where: { userId },
    select: { onboardingCompletedAt: true },
  });
  if (p && !p.onboardingCompletedAt)
    await tx.profile.update({ where: { userId }, data: { onboardingStep: step } });
}
