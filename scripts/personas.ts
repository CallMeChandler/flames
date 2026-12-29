/**
 * Staff test personas: synthetic DEMO profiles that only staff accounts can see, and that admins
 * can act as from /admin → Test personas (likes, matches, chat). See docs/DECISIONS.md.
 *
 *   pnpm personas seed      # create the personas in prisma/fixtures/personas.ts (idempotent)
 *   pnpm personas remove    # delete every persona, their photos, likes, matches and chats
 *   ENV_FILE=.env.staging pnpm personas seed
 *
 * Faces are AI-generated images of people who don't exist, read from .local/personas/<slug>.jpg
 * (git-ignored, never committed). Refuses to run unless the target environment has
 * STAFF_TEST_PERSONAS=true or DEMO_MODE=true, so real members can never see them.
 */
import { config } from "dotenv";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PERSONAS } from "../prisma/fixtures/personas";

config({ path: process.env.ENV_FILE ?? ".env", override: !!process.env.ENV_FILE, quiet: true });

const EMAIL_SUFFIX = ".persona@example.test";
const FACES = path.resolve(".local/personas");

function fail(msg: string): never {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

/** Minimal storage writer matching src/lib/storage (local folder, or an S3-compatible bucket). */
function storage() {
  const provider = process.env.STORAGE_PROVIDER ?? "local";
  if (provider === "local") {
    const root = path.resolve(".local/storage");
    return {
      name: "local",
      async put(key: string, bytes: Buffer) {
        await mkdir(path.dirname(path.join(root, key)), { recursive: true });
        await writeFile(path.join(root, key), bytes);
      },
      async del(key: string) {
        await unlink(path.join(root, key)).catch(() => {});
      },
    };
  }
  const r2 = provider === "r2";
  const endpoint = r2
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : process.env.S3_ENDPOINT;
  const bucket = r2 ? process.env.R2_BUCKET : process.env.S3_BUCKET;
  const accessKeyId = r2 ? process.env.R2_ACCESS_KEY_ID : process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = r2 ? process.env.R2_SECRET_ACCESS_KEY : process.env.S3_SECRET_ACCESS_KEY;
  if (!bucket || !accessKeyId || !secretAccessKey) fail(`incomplete ${provider} storage settings`);
  const client = new S3Client({
    region: r2 ? "auto" : (process.env.S3_REGION ?? "us-east-1"),
    endpoint,
    forcePathStyle: !r2 && process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId, secretAccessKey },
  });
  return {
    name: `${provider} (${bucket})`,
    async put(key: string, bytes: Buffer) {
      await client.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: bytes, ContentType: "image/webp" }),
      );
    },
    async del(key: string) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => {});
    },
  };
}

/**
 * Three portrait (4:5) photos from one 1024² face. The generator frames faces tightly, so the main
 * photo sets the face on a taller canvas over a blurred extension of itself (the app's dark name
 * gradient covers the join), giving head-and-shoulders framing. Cropping off the bottom 84px
 * also removes the generator's corner watermark.
 */
async function photos(face: Buffer) {
  const meta = await sharp(face).metadata();
  if (meta.width !== 1024 || meta.height !== 1024) fail("expected 1024×1024 face images");
  const W = 1024;
  const H = 1280;
  const top = await sharp(face).extract({ left: 0, top: 0, width: W, height: 940 }).toBuffer();
  const fade = Buffer.from(
    `<svg width="${W}" height="940"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0.78" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>` +
      `</linearGradient></defs><rect width="${W}" height="940" fill="url(#g)"/></svg>`,
  );
  const faded = await sharp(top)
    .ensureAlpha()
    .composite([{ input: fade, blend: "dest-in" }])
    .png()
    .toBuffer();
  const backdrop = await sharp(top)
    .resize(W, H, { fit: "cover" })
    .blur(48)
    .modulate({ brightness: 0.8 })
    .toBuffer();
  const tall = await sharp(backdrop)
    .composite([{ input: faded, top: 0, left: 0 }])
    .png()
    .toBuffer();
  const main = sharp(tall).resize(800, 1000);
  return Promise.all([
    main.clone().webp({ quality: 82 }).toBuffer(),
    sharp(face)
      .extract({ left: 144, top: 0, width: 736, height: 920 })
      .resize(800, 1000)
      .modulate({ saturation: 1.18, brightness: 1.04, hue: -6 })
      .webp({ quality: 82 })
      .toBuffer(),
    main.clone().flop().greyscale().linear(1.12, -12).webp({ quality: 82 }).toBuffer(),
  ]);
}

async function main() {
  const cmd = process.argv[2];
  if (cmd !== "seed" && cmd !== "remove") fail("usage: pnpm personas seed|remove");
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) fail("DIRECT_URL or DATABASE_URL is required");
  const allowed = process.env.STAFF_TEST_PERSONAS === "true" || process.env.DEMO_MODE === "true";
  if (cmd === "seed" && !allowed)
    fail("this environment has STAFF_TEST_PERSONAS=false. Turn it on there first.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const store = storage();
  console.info(`Database host: ${new URL(url).hostname}\nStorage: ${store.name}`);
  try {
    if (cmd === "remove") {
      const users = await db.user.findMany({
        where: { email: { endsWith: EMAIL_SUFFIX } },
        select: { id: true, photos: { select: { objectKey: true } } },
      });
      for (const u of users) for (const p of u.photos) await store.del(p.objectKey);
      const { count } = await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
      console.info(`Removed ${count} personas.`);
      return;
    }

    const [prompts, interests] = await Promise.all([
      db.promptDefinition.findMany(),
      db.interest.findMany(),
    ]);
    if (!prompts.length || !interests.length) fail("catalog is empty. Run pnpm db:catalog first.");
    let created = 0;
    for (const p of PERSONAS) {
      const email = `${p.slug}${EMAIL_SUFFIX}`;
      if (await db.user.findUnique({ where: { email } })) continue;
      const face = await readFile(path.join(FACES, `${p.slug}.jpg`)).catch(() =>
        fail(`missing face image .local/personas/${p.slug}.jpg`),
      );
      const images = await photos(face);
      const keys = images.map(() => `photos/${randomBytes(18).toString("base64url")}.webp`);
      for (const [k, bytes] of images.entries()) await store.put(keys[k]!, bytes);

      const id = crypto.randomUUID();
      await db.$transaction(
        async (tx) => {
          await tx.user.create({ data: { id, email, name: p.name, emailVerified: true } });
          await tx.profile.create({
            data: {
              userId: id,
              displayName: p.name,
              dob: new Date(`${p.dob}T00:00:00Z`),
              gender: p.gender,
              pronouns: p.pronouns,
              course: p.course,
              branch: p.branch,
              graduationYear: p.year,
              status: "ACTIVE",
              onboardingStep: "done",
              onboardingCompletedAt: new Date(),
              lastActiveDay: new Date(),
              isDemo: true,
            },
          });
          await tx.eligibility.create({
            data: {
              userId: id,
              ageStatus: "APPROVED",
              ageMethod: "STAFF_TEST_PERSONA",
              campusStatus: "APPROVED",
              campusMethod: "STAFF_TEST_PERSONA",
              photoStatus: "PASSED",
              verifiedAt: new Date(),
            },
          });
          for (const mode of ["SPARK", "CIRCLE", "HANGOUTS"] as const)
            await tx.modePreference.create({
              data: {
                userId: id,
                mode,
                enabled: p.modes.includes(mode),
                ageMin: 18,
                ageMax: 35,
                seekingGenders: mode === "SPARK" ? ["WOMAN", "MAN", "NONBINARY"] : [],
                intention: mode === "SPARK" ? p.intention : null,
              },
            });
          for (const [k, objectKey] of keys.entries())
            await tx.photo.create({
              data: {
                ownerId: id,
                objectKey,
                sortOrder: k,
                status: "APPROVED",
                verificationState: "PASSED",
                faceMatch: k === 0 ? true : null,
                mimeType: "image/webp",
                width: 800,
                height: 1000,
                isDemo: true,
              },
            });
          for (const [k, [slug, answer]] of p.prompts.entries()) {
            const def = prompts.find((x) => x.slug === slug);
            if (!def) throw new Error(`unknown prompt ${slug}`);
            await tx.promptAnswer.create({
              data: { userId: id, promptId: def.id, answer, sortOrder: k },
            });
          }
          const picked = interests.filter((x) => p.interests.includes(x.slug));
          await tx.userInterest.createMany({
            data: picked.map((x) => ({ userId: id, interestId: x.id })),
          });
          await tx.notificationPreference.create({ data: { userId: id } });
        },
        { timeout: 60_000, maxWait: 15_000 },
      );
      created++;
      console.info(`  + ${p.name}`);
    }
    console.info(
      `Personas ready: ${created} created, ${PERSONAS.length - created} already there. ` +
        "Only staff accounts can see them.",
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
