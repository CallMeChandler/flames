/**
 * DEVELOPMENT SEED — synthetic data only. Every person is fictional, every photo is a generated
 * abstract graphic stamped "DEMO", and hangouts are made up. Campus spots are the owner's list. Refuses to run
 * in production. Idempotent: safe to run repeatedly.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CAMPUS_SPOTS, INTERESTS, PROMPTS } from "./fixtures/catalog";

if (process.env.NODE_ENV === "production" || process.env.DEMO_MODE !== "true") {
  console.error("Refusing to seed: requires DEMO_MODE=true and NODE_ENV != production.");
  process.exit(1);
}

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

const PALETTES = [
  ["#FF416C", "#FFB76B"],
  ["#A78BFA", "#FF7255"],
  ["#151116", "#FF416C"],
  ["#FFAD66", "#A78BFA"],
  ["#FF7255", "#FFF4EB"],
  ["#3B2A4A", "#FFB76B"],
];

async function demoImage(seed: number, label: string) {
  const [a, b] = PALETTES[seed % PALETTES.length]!;
  const r = (n: number) => ((seed * 9301 + n * 49297) % 233280) / 233280;
  const shapes = Array.from(
    { length: 5 },
    (_, i) =>
      `<circle cx="${Math.round(r(i) * 600)}" cy="${Math.round(r(i + 7) * 750)}" r="${Math.round(60 + r(i + 3) * 160)}" fill="${i % 2 ? a : b}" opacity="0.55"/>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="600" height="750" fill="url(#g)"/>${shapes}
    <text x="40" y="690" font-family="sans-serif" font-size="56" font-weight="700" fill="#FFF4EB">${label}</text>
    <text x="40" y="100" font-family="sans-serif" font-size="30" font-weight="700" fill="#FFF4EB" opacity="0.9">DEMO · SYNTHETIC</text>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 80 }).toBuffer();
}

const FIRST = [
  "Ira",
  "Kabir",
  "Meher",
  "Vihaan",
  "Tara",
  "Ayaan",
  "Noor",
  "Reyansh",
  "Zoya",
  "Arjun",
  "Sana",
  "Dev",
  "Anaya",
  "Rohan",
  "Kiara",
  "Neil",
  "Riya",
  "Ishaan",
  "Myra",
  "Aditya",
  "Pari",
  "Kian",
  "Elina",
  "Veer",
];
const GENDERS = ["WOMAN", "MAN"] as const;

async function main() {
  for (const [slug, text, category] of PROMPTS)
    await db.promptDefinition.upsert({
      where: { slug },
      create: { slug, text, category },
      update: { text, category },
    });
  for (const [slug, label, category] of INTERESTS)
    await db.interest.upsert({
      where: { slug },
      create: { slug, label, category },
      update: { label, category },
    });
  await db.hotspot.createMany({ data: CAMPUS_SPOTS, skipDuplicates: true });
  // Made-up spots from before the campus list existed.
  await db.hotspot.updateMany({ where: { isDemo: true }, data: { active: false } });

  const prompts = await db.promptDefinition.findMany();
  const interests = await db.interest.findMany();
  const hotspots = await db.hotspot.findMany({
    where: { active: true },
    orderBy: { slug: "asc" },
  });
  const storageDir = path.resolve(".local/storage/photos");
  await mkdir(storageDir, { recursive: true });

  const people: string[] = [];
  for (let i = 0; i < FIRST.length; i++) {
    const name = FIRST[i]!;
    const email = `${name.toLowerCase()}.demo@example.test`;
    const gender = i % 7 === 6 ? "NONBINARY" : GENDERS[i % 2]!;
    const existing = await db.user.findUnique({ where: { email } });
    const id = existing?.id ?? crypto.randomUUID();
    people.push(id);
    if (existing) continue;
    const year = 2001 + (i % 6);
    await db.user.create({ data: { id, email, name, emailVerified: true } });
    await db.profile.create({
      data: {
        userId: id,
        displayName: name,
        dob: new Date(Date.UTC(year, i % 12, 1 + (i % 27))),
        gender,
        pronouns: gender === "WOMAN" ? "she/her" : gender === "MAN" ? "he/him" : "they/them",
        course: ["B.Tech", "B.Arch", "MBA", "M.Sc", "BBA"][i % 5]!,
        branch: ["CSE", "ECE", "Mechanical", "Architecture", "Physics", "Management"][i % 6]!,
        graduationYear: 2026 + (i % 4),
        status: "ACTIVE",
        onboardingStep: "done",
        onboardingCompletedAt: new Date(),
        isDemo: true,
        lastActiveDay: new Date(Date.now() - (i % 9) * 86400_000),
      },
    });
    await db.eligibility.create({
      data: {
        userId: id,
        ageStatus: "APPROVED",
        ageMethod: "DEMO_FIXTURE",
        campusStatus: "APPROVED",
        campusMethod: "DEMO_FIXTURE",
        photoStatus: "PASSED",
        verifiedAt: new Date(),
      },
    });
    for (const [mode, enabled] of [
      ["SPARK", i % 5 !== 4],
      ["CIRCLE", true],
      ["HANGOUTS", i % 3 !== 2],
    ] as const) {
      await db.modePreference.create({
        data: {
          userId: id,
          mode,
          enabled,
          ageMin: 18,
          ageMax: 30,
          seekingGenders:
            mode === "SPARK"
              ? gender === "WOMAN"
                ? ["MAN", "NONBINARY"]
                : gender === "MAN"
                  ? ["WOMAN", "NONBINARY"]
                  : ["WOMAN", "MAN", "NONBINARY"]
              : [],
          intention: mode === "SPARK" ? ["long_term", "open", "casual", "unsure"][i % 4]! : null,
        },
      });
    }
    for (let p = 0; p < 3; p++) {
      const bytes = await demoImage(i * 3 + p, name);
      const key = `photos/${randomBytes(18).toString("base64url")}.webp`;
      await writeFile(path.resolve(".local/storage", key), bytes);
      await db.photo.create({
        data: {
          ownerId: id,
          objectKey: key,
          sortOrder: p,
          status: "APPROVED",
          verificationState: "PASSED",
          faceMatch: p === 0 ? true : null,
          mimeType: "image/webp",
          width: 600,
          height: 750,
          isDemo: true,
        },
      });
    }
    const chosen = [
      prompts[i % prompts.length]!,
      prompts[(i + 5) % prompts.length]!,
      prompts[(i + 11) % prompts.length]!,
    ];
    const answers = [
      "Sunrise run, long lunch, then sketching by the water until it gets dark.",
      "Asking good follow-up questions.",
      "Pineapple belongs on pizza and I have receipts.",
      "Chai. It's a personality, not a drink.",
      "Bouldering, badly but enthusiastically.",
      "Whether aliens would find us interesting.",
      "Board games, a long walk and someone else cooking.",
      "Chai Corner at 5, then we pick a direction and keep walking.",
    ];
    for (const [k, pd] of chosen.entries())
      await db.promptAnswer.create({
        data: {
          userId: id,
          promptId: pd.id,
          answer: answers[(i + k) % answers.length]!,
          sortOrder: k,
        },
      });
    const picks = [0, 1, 2, 3, 4].map((k) => interests[(i * 3 + k * 7) % interests.length]!);
    await db.userInterest.createMany({
      data: [...new Set(picks.map((x) => x.id))].map((interestId) => ({ userId: id, interestId })),
      skipDuplicates: true,
    });
    await db.profileHotspot.createMany({
      data: [hotspots[i % hotspots.length]!, hotspots[(i + 3) % hotspots.length]!].map((h) => ({
        userId: id,
        hotspotId: h.id,
      })),
      skipDuplicates: true,
    });
    // Synthetic lifestyle values: most kept PRIVATE (the default); a few shared to exercise rules.
    const drink = ["never", "socially", "occasionally"][i % 3]!;
    await db.lifestylePreference.create({
      data: {
        userId: id,
        category: "DRINKING",
        value: drink,
        visibility: i % 2 ? "PUBLIC" : "PRIVATE",
        matchingConsent: i % 2 === 1,
      },
    });
    await db.lifestylePreference.create({
      data: {
        userId: id,
        category: "SLEEP",
        value: ["early_bird", "night_owl", "flexible"][i % 3]!,
        visibility: "MATCH_ONLY",
        matchingConsent: true,
      },
    });
    await db.notificationPreference.create({ data: { userId: id } });
  }

  // Demo staff account (admin). Sign in with the dev mailbox OTP.
  const adminEmail = "admin.demo@example.test";
  const admin =
    (await db.user.findUnique({ where: { email: adminEmail } })) ??
    (await db.user.create({
      data: { id: crypto.randomUUID(), email: adminEmail, name: "Demo Admin", emailVerified: true },
    }));
  await db.staffRole.upsert({
    where: { userId: admin.id },
    create: { userId: admin.id, role: "ADMIN" },
    update: { role: "ADMIN" },
  });

  // Demo hangouts and circles.
  if ((await db.hangout.count({ where: { isDemo: true } })) === 0) {
    const plans = [
      [
        "Sunset chai + sketching",
        "Bring a notebook or don't. We'll sit on the steps and draw whatever looks good.",
        "creative",
        "lower-lawn",
        6,
      ],
      [
        "Evening badminton doubles",
        "Casual games, all levels welcome. Spare racquets available.",
        "sports",
        "sports-ground",
        4,
      ],
      [
        "Open mic warm-up",
        "Low-stakes jam before the weekend open mic. Instruments optional.",
        "music",
        "upper-lawn",
        10,
      ],
      [
        "Study sprint",
        "Two 45-minute focus sessions with a snack break.",
        "study",
        "laxmi-canteen",
        8,
      ],
    ] as const;
    for (const [k, [title, description, category, hs, cap]] of plans.entries()) {
      const host = people[k * 2]!;
      const start = new Date(Date.now() + (k + 1) * 86400_000 + 17 * 3600_000);
      const h = await db.hangout.create({
        data: {
          hostId: host,
          hotspotId: hotspots.find((x) => x.slug === hs)!.id,
          title,
          description,
          category,
          startsAt: start,
          endsAt: new Date(start.getTime() + 2 * 3600_000),
          capacity: cap,
          joinPolicy: k % 2 ? "APPROVAL" : "OPEN",
          isDemo: true,
          members: { create: { userId: host, role: "HOST", status: "ACCEPTED" } },
        },
      });
      await db.conversation.create({
        data: { kind: "HANGOUT", hangoutId: h.id, members: { create: { userId: host } } },
      });
    }
  }
  if ((await db.circle.count({ where: { isDemo: true } })) === 0) {
    const circles: [string, string, string][] = [
      ["Night Owls Club", "coding", "Late-night builders, debuggers and chai drinkers."],
      ["Weekend Trekkers", "trekking", "Plan easy weekend walks and the odd sunrise hike."],
      ["Board Game Table", "board-games", "Strategy, party games and friendly rivalry."],
    ];
    for (const [k, [name, slug, desc]] of circles.entries()) {
      const interest = interests.find((x) => x.slug === slug);
      const owner = people[k + 1]!;
      const c = await db.circle.create({
        data: {
          slug: `demo-${slug}`,
          name,
          description: desc,
          interestId: interest?.id ?? null,
          createdById: owner,
          isDemo: true,
          members: { create: { userId: owner, role: "OWNER" } },
        },
      });
      await db.conversation.create({
        data: { kind: "GROUP", circleId: c.id, members: { create: { userId: owner } } },
      });
    }
  }
  console.info(
    `Seeded ${people.length} synthetic demo members, ${CAMPUS_SPOTS.length} campus spots, catalog, admin (${adminEmail}).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
