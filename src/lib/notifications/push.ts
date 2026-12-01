import "server-only";
import * as webpush from "web-push";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { CAMPUS_TZ } from "@/lib/eligibility/rules";
import type { NotificationType } from "@/generated/prisma/enums";

/** Push payload is always generic: "FLAMES" + "You have something new". Nothing sensitive. */
export async function sendPush(userId: string, _type: NotificationType, refId: string | null) {
  const e = env();
  if (!e.VAPID_PUBLIC_KEY || !e.VAPID_PRIVATE_KEY || !e.VAPID_SUBJECT) return; // push not configured
  const prefs = await db.notificationPreference.findUnique({ where: { userId } });
  if (!prefs?.pushEnabled || inQuietHours(prefs.quietHoursStart, prefs.quietHoursEnd)) return;
  webpush.setVapidDetails(e.VAPID_SUBJECT, e.VAPID_PUBLIC_KEY, e.VAPID_PRIVATE_KEY);
  const subs = await db.pushSubscription.findMany({ where: { userId } });
  const payload = JSON.stringify({
    title: "FLAMES",
    body: "You have something new",
    url: refId ? "/notifications" : "/",
  });
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          { TTL: 3600 },
        );
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410)
          await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
      }
    }),
  );
}

export function inQuietHours(start: number | null, end: number | null, now = new Date()) {
  if (start == null || end == null || start === end) return false;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPUS_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const mins = h * 60 + m;
  return start < end ? mins >= start && mins < end : mins >= start || mins < end;
}
