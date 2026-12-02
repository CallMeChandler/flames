import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

function createClient() {
  const e = env();
  const adapter =
    e.DB_DRIVER === "neon"
      ? new PrismaNeon({ connectionString: e.DATABASE_URL })
      : new PrismaPg({ connectionString: e.DATABASE_URL, max: e.NODE_ENV === "test" ? 30 : 10 });
  return new PrismaClient({
    adapter,
    log: e.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    // Defaults (2s wait / 5s run) are tight for a remote serverless database under contention;
    // SERIALIZABLE retries in tx.ts handle conflicts, this only governs waiting for a connection.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
}

const g = globalThis as unknown as { __flamesPrisma?: PrismaClient };

/** One client per process (cached on globalThis so dev hot reloads don't open new pools).
 *  After `prisma generate` in development, restart `pnpm dev` to pick up the new schema. */
function client(): PrismaClient {
  g.__flamesPrisma ??= createClient();
  return g.__flamesPrisma;
}

/**
 * Lazily-constructed client: configuration is validated on first use at runtime (and at boot via
 * instrumentation.ts), never at build time, so builds don't need production secrets.
 */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const c = client();
    const v = Reflect.get(c, prop, c) as unknown;
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(c) : v;
  },
});

export type Db = PrismaClient;
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
