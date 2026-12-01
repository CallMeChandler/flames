import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { CONSENT_VERSION } from "@/lib/services/onboarding";

const sub = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

export const GET = route(async () => {
  await requireUser();
  return { vapidPublicKey: env().VAPID_PUBLIC_KEY ?? null };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  if (!env().VAPID_PUBLIC_KEY)
    throw new AppError("UNAVAILABLE", "Push notifications aren't configured");
  const s = await body(req, sub);
  await db.$transaction(async (tx) => {
    const existing = await tx.pushSubscription.findUnique({ where: { endpoint: s.endpoint } });
    if (existing && existing.userId !== userId)
      await tx.pushSubscription.delete({ where: { id: existing.id } });
    await tx.pushSubscription.upsert({
      where: { endpoint: s.endpoint },
      create: { userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth },
      update: { userId, p256dh: s.keys.p256dh, auth: s.keys.auth },
    });
    await tx.notificationPreference.upsert({
      where: { userId },
      create: { userId, pushEnabled: true },
      update: { pushEnabled: true },
    });
    await tx.consent.create({
      data: { userId, purpose: "PUSH_NOTIFICATIONS", version: CONSENT_VERSION },
    });
  });
  return { ok: true };
});
export const DELETE = route(async () => {
  const { userId } = await requireUser();
  await db.pushSubscription.deleteMany({ where: { userId } });
  await db.notificationPreference.updateMany({ where: { userId }, data: { pushEnabled: false } });
  return { ok: true };
});
