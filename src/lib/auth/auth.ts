import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins/email-otp";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { bannedEmail, emailAdapter, otpEmail } from "@/lib/email";
import { APIError } from "better-auth/api";
import { isAccountBanned, isEmailBanned } from "@/lib/services/ban-check";

const banned = () =>
  new APIError("FORBIDDEN", { code: "BANNED", message: "This account can't use FLAMES." });

function createAuth() {
  const e = env();
  const google =
    e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: e.GOOGLE_CLIENT_ID, clientSecret: e.GOOGLE_CLIENT_SECRET } }
      : undefined;
  return betterAuth({
    appName: "FLAMES",
    baseURL: e.BETTER_AUTH_URL ?? e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    trustedOrigins: [e.APP_URL],
    database: prismaAdapter(db, { provider: "postgresql" }),
    emailAndPassword: { enabled: false },
    socialProviders: google,
    // Bans hold for every sign-in method: no new account and no new session.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (await isEmailBanned(user.email)) throw banned();
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (await isAccountBanned(session.userId)) throw banned();
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      freshAge: 60 * 15,
    },
    advanced: {
      useSecureCookies: e.NODE_ENV === "production",
      database: { generateId: () => crypto.randomUUID() },
    },
    rateLimit: {
      enabled: e.NODE_ENV !== "test",
      storage: "database",
      modelName: "rateLimit",
      window: 60,
      max: 60,
      customRules: {
        "/email-otp/send-verification-otp": { window: 60 * 10, max: 5 },
        "/sign-in/email-otp": { window: 60 * 10, max: 10 },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp }) {
          // Same response whether or not the address exists: avoids account enumeration. A banned
          // address gets a short explanation instead of a code; the screen looks the same.
          if (await isEmailBanned(email)) {
            await emailAdapter().send({ to: email, ...bannedEmail() });
            return;
          }
          await emailAdapter().send({ to: email, ...otpEmail(otp) });
        },
      }),
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const g = globalThis as unknown as { __flamesAuth?: Auth };

export function auth(): Auth {
  g.__flamesAuth ??= createAuth();
  return g.__flamesAuth;
}
