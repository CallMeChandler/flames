import "server-only";
import { db, type Tx } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";

/** Append-only audit trail. Metadata must be non-sensitive (ids, reason codes, states). */
export async function audit(
  client: Tx | typeof db,
  entry: {
    actorId: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    metadata?: Record<string, unknown>;
  },
) {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      metadata: (entry.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}
