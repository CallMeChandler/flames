import type { Page } from "@playwright/test";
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
  // The demo members share one database, so a match from another test can be waiting to be shown.
  const reveal = page.getByRole("dialog", { name: /wasn't just you|connections just click/ });
  await page.addLocatorHandler(reveal, async () => {
    await reveal.getByRole("button", { name: "Keep exploring" }).click();
  });
  await clearMail(email);
  const consoleErrors: string[] = [];
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300));
  };
  page.on("console", onConsole);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  const sent = page
    .waitForResponse((r) => r.url().includes("/email-otp/send-verification-otp"), {
      timeout: 15_000,
    })
    .catch(() => null);
  await page.getByRole("button", { name: "Send code" }).click();
  const heading = page.getByRole("heading", { name: "Check your inbox." });
  const shown = await heading
    .waitFor({ state: "visible", timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  if (!shown) {
    // Diagnostics for CI annotations: what the server said, what the page showed, what broke.
    const res = await sent;
    const alert = await page
      .getByRole("alert")
      .allTextContents()
      .catch(() => []);
    throw new Error(
      `Sign-in step failed. send-otp: ${
        res ? `${res.status()} ${(await res.text().catch(() => "")).slice(0, 200)}` : "NO REQUEST"
      } | alert: ${alert.join(" / ") || "none"} | url: ${page.url()} | console errors: ${
        consoleErrors.slice(-3).join(" || ") || "none"
      }`,
    );
  }
  page.off("console", onConsole);
  await page.getByLabel("6-digit code").fill(await latestOtp(email));
  await page.getByRole("button", { name: "Continue" }).click();
}
