import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { drainOutbox } from "@/lib/notifications/outbox";
import { archiveEndedHangouts } from "@/lib/services/hangouts";
import { db } from "@/lib/db";
import { cleanupAbandonedAttachments } from "@/lib/services/attachments";
import { expireDoubleDates } from "@/lib/services/double-dates";
import { expireMissedConnections } from "@/lib/services/missed-connections";
import { runRetention } from "@/lib/services/retention";

/**
 * Scheduled maintenance. Requires `Authorization: Bearer $CRON_SECRET`; disabled (404) if unset.
 * GET is what Vercel Cron sends (with that header); POST is for other schedulers and curl.
 */
export async function GET(req: NextRequest) {
  return POST(req);
}

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (
    !secret ||
    got.length !== secret.length ||
    !timingSafeEqual(Buffer.from(got), Buffer.from(secret))
  )
    return new NextResponse(null, { status: 404 });
  const delivered = await drainOutbox(200);
  const archived = await archiveEndedHangouts();
  const expired = await db.verificationSession.updateMany({
    where: { state: "CREATED", expiresAt: { lt: new Date(Date.now() - 3600_000) } },
    data: { state: "EXPIRED" },
  });
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const limits = await db.appRateLimit.deleteMany({
    where: { windowStart: { lt: new Date(Date.now() - 2 * 86400_000) } },
  });
  const attachments = await cleanupAbandonedAttachments();
  const doubleDates = await expireDoubleDates();
  const missed = await expireMissedConnections();
  const retention = await runRetention();
  return NextResponse.json({
    delivered,
    abandonedAttachments: attachments,
    expiredDoubleDates: doubleDates,
    expiredMissedConnections: missed,
    retention,
    archived,
    expiredVerifications: expired.count,
    expiredSessions: sessions.count,
    rateLimitRows: limits.count,
  });
}
