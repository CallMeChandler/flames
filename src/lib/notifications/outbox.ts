import "server-only";
import { db, type Tx } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { realtime } from "@/lib/realtime";
import type { RealtimeEvent } from "@/lib/realtime/events";
import { sendPush } from "./push";
import type { NotificationType } from "@/generated/prisma/enums";

export type OutboxPayload =
  | { kind: "realtime"; userIds: string[]; event: RealtimeEvent }
  | { kind: "push"; userId: string; type: NotificationType; refId?: string | null };

/** Recorded in the same transaction as the domain change; delivered after commit. */
export async function enqueue(
  tx: Tx,
  type: string,
  aggregateId: string,
  dedupeKey: string,
  payload: OutboxPayload,
) {
  await tx.outboxEvent.createMany({
    data: [{ type, aggregateId, dedupeKey, payload: payload as Prisma.InputJsonValue }],
    skipDuplicates: true,
  });
}

/** Delivers pending events. Safe to run concurrently (SKIP LOCKED) and repeatedly (dedupe keys). */
export async function drainOutbox(limit = 50): Promise<number> {
  const claimed = await db.$queryRaw<{ id: string; payload: OutboxPayload; attempts: number }[]>`
    UPDATE "outbox_event" SET "attempts" = "attempts" + 1, "nextAttemptAt" = now() + interval '30 seconds'
    WHERE "id" IN (
      SELECT "id" FROM "outbox_event"
      WHERE "status" = 'PENDING' AND "nextAttemptAt" <= now()
      ORDER BY "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED
    ) RETURNING "id", "payload", "attempts"`;
  for (const ev of claimed) {
    try {
      if (ev.payload.kind === "realtime")
        await realtime().publish(ev.payload.userIds, ev.payload.event);
      else await sendPush(ev.payload.userId, ev.payload.type, ev.payload.refId ?? null);
      await db.outboxEvent.update({
        where: { id: ev.id },
        data: { status: "DONE", processedAt: new Date(), lastError: null },
      });
    } catch (err) {
      const failed = ev.attempts >= 8;
      await db.outboxEvent.update({
        where: { id: ev.id },
        data: {
          status: failed ? "FAILED" : "PENDING",
          lastError: err instanceof Error ? err.message.slice(0, 200) : "error",
          nextAttemptAt: new Date(Date.now() + Math.min(3600, 2 ** ev.attempts) * 1000),
        },
      });
    }
  }
  return claimed.length;
}

/** Best-effort immediate delivery after the response; the cron route retries anything left. */
export function kickOutbox() {
  if (process.env.NODE_ENV === "test") return; // tests drain explicitly
  void (async () => {
    try {
      const { after } = await import("next/server");
      after(() => drainOutbox().catch(() => {}));
    } catch {
      void drainOutbox().catch(() => {});
    }
  })();
}
