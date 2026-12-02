/**
 * Sends one test email through the configured SMTP account, to check credentials and delivery
 * before wiring it into a deployment. Reads settings from ENV_FILE (default .env).
 *
 *   ENV_FILE=.env.staging pnpm email:test you@example.com
 *
 * Prints only the outcome; never the password or the provider's full response.
 */
import { config } from "dotenv";
import nodemailer from "nodemailer";

config({ path: process.env.ENV_FILE ?? ".env", quiet: true });
const to = process.argv[2];
const e = process.env;

async function main() {
  if (!to) throw new Error("Usage: pnpm email:test <recipient>");
  for (const k of ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "EMAIL_FROM"])
    if (!e[k]) throw new Error(`${k} is not set in ${process.env.ENV_FILE ?? ".env"}`);
  const secure = e.SMTP_SECURE === "true";
  const t = nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: Number(e.SMTP_PORT ?? 587),
    secure,
    requireTLS: !secure,
    auth: { user: e.SMTP_USER, pass: e.SMTP_PASSWORD },
    connectionTimeout: 10_000,
  });
  await t.verify();
  console.info(`Connected and authenticated to ${e.SMTP_HOST}:${e.SMTP_PORT ?? 587} (TLS on).`);
  const info = await t.sendMail({
    from: e.EMAIL_FROM,
    to,
    subject: "123456 is your FLAMES sign-in code (test)",
    text: "This is a test of FLAMES sign-in email delivery. No action needed.",
  });
  console.info(`Sent. Accepted by server: ${info.accepted.length ? "yes" : "no"}.`);
}

main().catch((err: unknown) => {
  const x = err as { code?: string; responseCode?: number; message?: string };
  console.error(`Failed: ${x.code ?? x.responseCode ?? ""} ${x.message?.split("\n")[0] ?? err}`);
  process.exit(1);
});
