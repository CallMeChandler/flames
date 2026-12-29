import { defineConfig } from "vitest/config";
import path from "node:path";

const alias = {
  "@": path.resolve(import.meta.dirname, "src"),
  "server-only": path.resolve(import.meta.dirname, "tests/stubs/empty.ts"),
};

// Shards can run side by side, each with its own throwaway Postgres: IT_PORT=54331 vitest --shard=2/3
const IT_PORT = process.env.IT_PORT ?? "54330";

const testEnv = {
  NODE_ENV: "test" as const,
  DEMO_MODE: "true",
  APP_URL: "http://localhost:3000",
  DATABASE_URL: `postgresql://flames:flames-test-only@127.0.0.1:${IT_PORT}/flames_it`,
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
  STORAGE_SIGNING_SECRET: "test-signing-secret-test-signing-secret-12",
  STORAGE_PROVIDER: "local",
  EMAIL_PROVIDER: "dev",
  VERIFICATION_PROVIDER: "mock",
  REALTIME_PROVIDER: "dev",
  ELIGIBILITY_PROVIDER: "dev_self_declaration",
  ENABLE_CANNABIS_PREFERENCES: "false",
  CRUSH_MAX_ACTIVE: "5",
  FEATURE_CHAT_IMAGES: "true",
  IMAGE_MODERATION_PROVIDER: "mock",
  FEATURE_GIFS: "true",
  FEATURE_DOUBLE_DATES: "true",
  FEATURE_MISSED_CONNECTIONS: "true",
  GIF_PROVIDER: "dev",
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
          env: testEnv,
        },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          env: testEnv,
          globalSetup: ["tests/integration/global-setup.ts"],
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
