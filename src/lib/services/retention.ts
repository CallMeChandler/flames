import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { storage } from "@/lib/storage";

const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000);

/** Deletes messages (and their stored images) in the given conversations. */
async function purgeConversations(ids: string[]) {
  if (!ids.length) return 0;
  const atts = await db.attachment.findMany({
    where: { conversationId: { in: ids } },
    select: { objectKey: true },
  });
  for (const a of atts)
    await storage()
      .delete(a.objectKey)
      .catch(() => {});
  await db.message.updateMany({
    where: { conversationId: { in: ids } },
    data: { replyToId: null },
  });
  const r = await db.message.deleteMany({ where: { conversationId: { in: ids } } });
  await db.attachment.deleteMany({ where: { conversationId: { in: ids } } });
  return r.count;
}

/**
 * Applies whichever retention periods are configured. Everything is off by default: nothing is
 * deleted until the owner sets a period. Each run is audited with counts only.
 */
export async function runRetention() {
  const e = env();
  const out: Record<string, number> = {};

  if (e.RETENTION_NOTIFICATIONS_DAYS)
    out.notifications = (
      await db.notification.deleteMany({
        where: { createdAt: { lt: daysAgo(e.RETENTION_NOTIFICATIONS_DAYS) } },
      })
    ).count;

  if (e.RETENTION_CLOSED_CHAT_DAYS) {
    // Closed 1:1 / double-date chats (unmatch, unfriend, block, cancelled plan).
    const closed = await db.conversation.findMany({
      where: {
        kind: { in: ["DATING", "FRIEND", "DOUBLE_DATE"] },
        archivedAt: { lt: daysAgo(e.RETENTION_CLOSED_CHAT_DAYS) },
      },
      select: { id: true },
      take: 500,
    });
    out.closedChatMessages = await purgeConversations(closed.map((c) => c.id));
  }

  if (e.RETENTION_ENDED_HANGOUT_CHAT_DAYS) {
    const ended = await db.conversation.findMany({
      where: {
        kind: "HANGOUT",
        hangout: { endsAt: { lt: daysAgo(e.RETENTION_ENDED_HANGOUT_CHAT_DAYS) } },
      },
      select: { id: true },
      take: 500,
    });
    out.hangoutChatMessages = await purgeConversations(ended.map((c) => c.id));
  }

  if (e.RETENTION_RESOLVED_REPORT_EVIDENCE_DAYS)
    out.reportEvidenceCleared = (
      await db.report.updateMany({
        where: {
          status: { in: ["ACTIONED", "DISMISSED"] },
          resolvedAt: { lt: daysAgo(e.RETENTION_RESOLVED_REPORT_EVIDENCE_DAYS) },
          NOT: { evidence: { equals: [] } },
        },
        data: { evidence: [] as Prisma.InputJsonValue, details: null },
      })
    ).count;

  if (e.RETENTION_VERIFICATION_SESSION_DAYS)
    out.verificationSessions = (
      await db.verificationSession.deleteMany({
        where: { createdAt: { lt: daysAgo(e.RETENTION_VERIFICATION_SESSION_DAYS) } },
      })
    ).count;

  if (e.RETENTION_AUDIT_LOG_DAYS)
    out.auditLogs = (
      await db.auditLog.deleteMany({
        where: { createdAt: { lt: daysAgo(e.RETENTION_AUDIT_LOG_DAYS) } },
      })
    ).count;

  // Dev mailbox (demo mode only) never needs to keep codes.
  if (e.DEMO_MODE)
    out.devEmails = (
      await db.devEmail.deleteMany({ where: { createdAt: { lt: daysAgo(1) } } })
    ).count;

  if (Object.values(out).some((n) => n > 0))
    await audit(db, {
      actorId: null,
      action: "retention.run",
      targetType: "system",
      metadata: out,
    });
  return out;
}
