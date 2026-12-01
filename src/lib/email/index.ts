import "server-only";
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

export function emailAdapter(): EmailAdapter {
  return env().EMAIL_PROVIDER === "resend" ? resendAdapter : devAdapter;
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
