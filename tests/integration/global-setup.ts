/**
 * Starts an isolated, throwaway PostgreSQL 18 (embedded-postgres binaries) on port 54330 and
 * applies the committed migrations from an empty database — this doubles as the
 * "migrations apply cleanly to an empty DB" check. Data is deleted on teardown.
 */
import EmbeddedPostgres from "embedded-postgres";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export default async function setup() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "flames-it-"));
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: "flames",
    password: "flames-test-only",
    port: Number(process.env.IT_PORT ?? 54330),
    persistent: false,
    onLog: () => {},
    postgresFlags: ["-c", "max_connections=300", "-c", "fsync=off"],
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("flames_it");
  execSync("./node_modules/.bin/prisma migrate deploy", {
    stdio: "pipe",
    env: {
      ...process.env,
      DATABASE_URL: `postgresql://flames:flames-test-only@127.0.0.1:${process.env.IT_PORT ?? 54330}/flames_it`,
      DIRECT_URL: "",
    },
  });
  return async () => {
    await pg.stop();
  };
}
