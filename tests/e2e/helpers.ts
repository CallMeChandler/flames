import { expect, type Page } from "@playwright/test";
import pg from "pg";

const DB =
  process.env.DATABASE_URL ?? "postgresql://flames:flames-local-only@127.0.0.1:54329/flames_dev";

/** Reads the latest OTP captured by the DEV mail adapter (demo mode only). */
export async function latestOtp(email: string): Promise<string> {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    for (let i = 0; i < 40; i++) {
      const r = await c.query(
        `SELECT subject FROM dev_email WHERE "to" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
        [email],
      );
      const m = r.rows[0]?.subject?.match(/^(\d{6})/);
      if (m) return m[1];
      await new Promise((res) => setTimeout(res, 250));
    }
    throw new Error("no otp");
  } finally {
    await c.end();
  }
}

export async function clearMail(email: string) {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  await c.query(`DELETE FROM dev_email WHERE "to" = $1`, [email]);
  // Local dev DB only: reset OTP rate-limit buckets so repeated E2E runs don't trip the (working) limiter.
  await c.query(`DELETE FROM rate_limit`);
  await c.end();
}

export async function signIn(page: Page, email: string) {
  await clearMail(email);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox." })).toBeVisible();
  await page.getByLabel("6-digit code").fill(await latestOtp(email));
  await page.getByRole("button", { name: "Continue" }).click();
}
