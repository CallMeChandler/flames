import { db } from "@/lib/db";
import { drainOutbox } from "@/lib/notifications/outbox";
import type { Gender, Mode } from "@/generated/prisma/enums";

export async function resetDb() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`,
  );
}

let seq = 0;
export async function catalog() {
  const prompt = await db.promptDefinition.upsert({
    where: { slug: "p1" },
    create: { slug: "p1", text: "Prompt one", category: "fun" },
    update: {},
  });
  const interest = await db.interest.upsert({
    where: { slug: "chess" },
    create: { slug: "chess", label: "Chess", category: "Games" },
    update: {},
  });
  const hotspot = await db.hotspot.upsert({
    where: { slug: "test-spot" },
    create: {
      slug: "test-spot",
      name: "Test spot",
      category: "food",
      description: "A test hotspot for integration tests.",
      mapX: 10,
      mapY: 10,
      isDemo: true,
    },
    update: {},
  });
  return { prompt, interest, hotspot };
}

type MemberOpts = {
  name?: string;
  gender?: Gender;
  seeking?: Gender[];
  modes?: Mode[];
  incognito?: Mode[];
  dob?: Date;
  status?: "ACTIVE" | "PAUSED" | "SUSPENDED" | "DRAFT";
  photo?: "PASSED" | "PENDING" | "FAILED";
  age?: "APPROVED" | "PENDING" | "DENIED";
  ageMin?: number;
  ageMax?: number;
};

/** Creates a fully onboarded, eligible member directly (fixtures for service-level tests). */
export async function member(o: MemberOpts = {}) {
  seq++;
  const id = crypto.randomUUID();
  const { prompt } = await catalog();
  const gender = o.gender ?? (seq % 2 ? "WOMAN" : "MAN");
  await db.user.create({
    data: { id, email: `m${seq}-${id.slice(0, 6)}@example.test`, name: o.name ?? `M${seq}` },
  });
  await db.profile.create({
    data: {
      userId: id,
      displayName: o.name ?? `M${seq}`,
      dob: o.dob ?? new Date(Date.UTC(2003, 0, 1)),
      gender,
      status: o.status ?? "ACTIVE",
      onboardingCompletedAt: o.status === "DRAFT" ? null : new Date(),
      isDemo: true,
    },
  });
  await db.eligibility.create({
    data: {
      userId: id,
      ageStatus: o.age ?? "APPROVED",
      campusStatus: "APPROVED",
      photoStatus: o.photo ?? "PASSED",
    },
  });
  const modes = o.modes ?? ["SPARK", "CIRCLE", "HANGOUTS"];
  for (const mode of ["SPARK", "CIRCLE", "HANGOUTS"] as const) {
    await db.modePreference.create({
      data: {
        userId: id,
        mode,
        enabled: modes.includes(mode),
        visibility: o.incognito?.includes(mode) ? "INCOGNITO" : "VISIBLE",
        seekingGenders: mode === "SPARK" ? (o.seeking ?? ["WOMAN", "MAN", "NONBINARY"]) : [],
        ageMin: o.ageMin ?? 18,
        ageMax: o.ageMax ?? 40,
      },
    });
  }
  const photo = await db.photo.create({
    data: {
      ownerId: id,
      objectKey: `photos/test${crypto.randomUUID().replace(/-/g, "")}.webp`,
      status: "APPROVED",
      verificationState: "PASSED",
      faceMatch: true,
    },
  });
  const answer = await db.promptAnswer.create({
    data: { userId: id, promptId: prompt.id, answer: "Something nice" },
  });
  return { id, photoId: photo.id, promptAnswerId: answer.id };
}

export async function flush() {
  while ((await drainOutbox(200)) > 0) {}
}
