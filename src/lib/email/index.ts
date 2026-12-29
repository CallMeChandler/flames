import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";
import { db } from "@/lib/db";

export type OutgoingEmail = { to: string; subject: string; text: string };

export interface EmailAdapter {
  readonly name: string;
  send(mail: OutgoingEmail): Promise<void>;
}

/** LOCAL DEVELOPMENT SUBSTITUTE: stores mail in the `dev_email` table for the /dev/mailbox page. */
const devAdapter: EmailAdapter = {
  name: "dev",
  async send(mail) {
    if (env().NODE_ENV === "production")
      throw new Error("dev email adapter disabled in production");
    await db.devEmail.create({ data: mail });
    console.info(
      `[dev-mail] captured "${mail.subject}" → ${mail.to.replace(/(.).+@/, "$1***@")} (see /dev/mailbox)`,
    );
  },
};

/** Resend HTTP API adapter (https://resend.com/docs/api-reference/emails/send-email). */
const resendAdapter: EmailAdapter = {
  name: "resend",
  async send(mail) {
    const e = env();
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${e.EMAIL_PROVIDER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: e.EMAIL_FROM,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
      }),
    });
    if (!res.ok) throw new Error(`email delivery failed with status ${res.status}`);
  },
};

/**
 * SMTP via Nodemailer. TLS is always used: implicit TLS on 465 (SMTP_SECURE=true) or mandatory
 * STARTTLS otherwise, with certificate verification on. One pooled transport per process.
 */
let smtp: Transporter | undefined;
function smtpTransport() {
  const e = env();
  smtp ??= nodemailer.createTransport({
    host: e.SMTP_HOST,
    port: e.SMTP_PORT,
    secure: e.SMTP_SECURE,
    requireTLS: !e.SMTP_SECURE,
    auth: { user: e.SMTP_USER, pass: e.SMTP_PASSWORD },
    pool: true,
    maxConnections: 3,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return smtp;
}

const smtpAdapter: EmailAdapter = {
  name: "smtp",
  async send(mail) {
    try {
      await smtpTransport().sendMail({
        from: env().EMAIL_FROM,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
      });
    } catch (err) {
      // Never log the address or provider response body; just the error class/code.
      const code = (err as { code?: string; responseCode?: number }) ?? {};
      throw new Error(`email delivery failed (${code.code ?? code.responseCode ?? "SMTP"})`);
    }
  },
};

/** Connectivity/auth check without sending anything (used by `pnpm email:verify`). */
export async function verifySmtp() {
  return smtpTransport().verify();
}

export function emailAdapter(): EmailAdapter {
  const p = env().EMAIL_PROVIDER;
  return p === "resend" ? resendAdapter : p === "smtp" ? smtpAdapter : devAdapter;
}

/** Sent instead of a code when the address is banned. */
export function bannedEmail(): Omit<OutgoingEmail, "to"> {
  return {
    subject: "This email address can't be used on FLAMES",
    text: [
      "Someone tried to sign in to FLAMES with this address. It has been banned, so we haven't sent a code.",
      "",
      "If you think that's a mistake, reply to this email and tell us what happened. A person will read it.",
    ].join("\n"),
  };
}

export function otpEmail(otp: string): Omit<OutgoingEmail, "to"> {
  return {
    subject: `${otp} is your FLAMES sign-in code`,
    text: [
      `Your FLAMES sign-in code is ${otp}.`,
      "",
      "It expires in 10 minutes. If you didn't request it, you can ignore this email — nobody can sign in without the code.",
      "",
      "FLAMES will never ask you for this code.",
    ].join("\n"),
  };
}
