/**
 * LOCAL DEVELOPMENT ONLY — runs a real PostgreSQL 18 server from the `embedded-postgres`
 * npm binaries. No Docker, sudo or cloud account required. Data lives in `.local/pg/<name>`
 * (git-ignored). Not used in production; production uses Neon via DATABASE_URL/DIRECT_URL.
 *
 * Usage: pnpm db:start            (dev cluster on port 54329, databases flames_dev + flames_test)
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import path from "node:path";

const port = Number(process.env.LOCAL_PG_PORT ?? 54329);
const dataDir = path.resolve(".local/pg/dev");

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "flames",
    password: "flames-local-only",
    port,
    persistent: true,
    onLog: () => {},
    // Neon runs with similar defaults; make transactions explicit in code instead.
    postgresFlags: ["-c", "max_connections=200"],
  });
  const fresh = !existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  if (fresh) {
    await pg.createDatabase("flames_dev");
    await pg.createDatabase("flames_test");
  }
  console.info(`[local-postgres] PostgreSQL listening on 127.0.0.1:${port}`);
  console.info(
    `[local-postgres] DATABASE_URL=postgresql://flames:flames-local-only@127.0.0.1:${port}/flames_dev`,
  );
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  // keep process alive
  setInterval(() => {}, 1 << 30);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
