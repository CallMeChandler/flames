import "server-only";
import { db } from "@/lib/db";
import { normaliseEmail } from "@/lib/validation/email";

/** Kept apart from bans.ts so the auth setup can use it without importing the admin service. */
export async function isEmailBanned(email: string): Promise<boolean> {
  const hit = await db.ban.findFirst({
    where: { kind: "EMAIL", value: normaliseEmail(email), liftedAt: null },
    select: { id: true },
  });
  return !!hit;
}

/** Banned by account id, or because the account's email address is banned. */
export async function isAccountBanned(userId: string): Promise<boolean> {
  const byId = await db.ban.findFirst({
    where: { kind: "ACCOUNT", value: userId, liftedAt: null },
    select: { id: true },
  });
  if (byId) return true;
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user ? isEmailBanned(user.email) : false;
}
