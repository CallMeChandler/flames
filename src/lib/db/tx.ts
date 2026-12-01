import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "./client";

/**
 * Runs `fn` in a SERIALIZABLE transaction and retries on serialization failures / deadlocks.
 * Used for invariants that must hold under concurrency (crush limit, mutual reveal, capacity).
 */
export async function serializable<T>(fn: (tx: Tx) => Promise<T>, attempts = 6): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await db.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 10_000,
        timeout: 20_000,
      });
    } catch (err) {
      lastErr = err;
      if (!isRetryable(err)) throw err;
      await new Promise((r) => setTimeout(r, 10 * 2 ** i + Math.random() * 25));
    }
  }
  throw lastErr;
}

function isRetryable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2034") return true; // write conflict / deadlock
    if (err.code === "P2002") return false;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /40001|40P01|could not serialize|deadlock detected|write conflict/i.test(msg);
}

/** Transaction-scoped advisory lock on an arbitrary string key (e.g. canonical pair). */
export async function lockKey(tx: Tx, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

export function canonicalPair(a: string, b: string): [low: string, high: string] {
  return a < b ? [a, b] : [b, a];
}
