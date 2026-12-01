import "server-only";
import { db } from "@/lib/db";
import { AppError } from "./errors";

/**
 * Fixed-window rate limiter backed by Postgres so it holds across serverless instances.
 * A single atomic upsert per call; no read-modify-write race.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "app_rate_limit" ("key", "count", "windowStart")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "app_rate_limit"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                     THEN 1 ELSE "app_rate_limit"."count" + 1 END,
      "windowStart" = CASE WHEN "app_rate_limit"."windowStart" < now() - make_interval(secs => ${windowSeconds})
                     THEN now() ELSE "app_rate_limit"."windowStart" END
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 0);
  if (count > limit)
    throw new AppError("RATE_LIMITED", "You're doing that too often. Try again shortly.");
}
