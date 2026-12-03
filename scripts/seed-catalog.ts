/**
 * Loads the product catalog: onboarding prompts and interests. Safe for staging and production:
 * no people, no photos and no demo hotspots (real hotspots are added by staff in /admin).
 * Idempotent: existing entries are updated in place, nothing is deleted.
 *
 *   pnpm db:catalog                          # uses DIRECT_URL or DATABASE_URL from .env
 *   ENV_FILE=.env.staging pnpm db:catalog    # another environment
 */
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { INTERESTS, PROMPTS } from "../prisma/fixtures/catalog";

config({ path: process.env.ENV_FILE ?? ".env", override: !!process.env.ENV_FILE, quiet: true });

async function main() {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DIRECT_URL or DATABASE_URL is required");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    console.info(`Database host: ${new URL(url).hostname}`);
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
    const [p, i] = await Promise.all([db.promptDefinition.count(), db.interest.count()]);
    console.info(`Catalog ready: ${p} prompts, ${i} interests.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
