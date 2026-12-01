import "server-only";
import { db, type Tx } from "@/lib/db";

type Client = Tx | typeof db;

/** All user ids with a block in either direction. */
export async function blockedIds(userId: string, client: Client = db): Promise<Set<string>> {
  const rows = await client.block.findMany({
    where: { OR: [{ actorId: userId }, { targetId: userId }] },
    select: { actorId: true, targetId: true },
  });
  return new Set(rows.map((r) => (r.actorId === userId ? r.targetId : r.actorId)));
}

export async function isBlockedEither(a: string, b: string, client: Client = db): Promise<boolean> {
  const n = await client.block.count({
    where: {
      OR: [
        { actorId: a, targetId: b },
        { actorId: b, targetId: a },
      ],
    },
  });
  return n > 0;
}
