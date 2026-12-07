import "server-only";
import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");
const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

/** Blank/unset → undefined (keep forever); otherwise an integer number of days ≥ min. */
const days = (min: number) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.coerce.number().int().min(min).optional(),
  );

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEMO_MODE: bool,
  APP_URL: z.url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: optionalString,
  DB_DRIVER: z.enum(["pg", "neon"]).default("pg"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: optionalString,
  EMAIL_PROVIDER: z.enum(["dev", "resend", "smtp"]).default("dev"),
  EMAIL_PROVIDER_API_KEY: optionalString,
  // SMTP via Nodemailer (any provider: Gmail/Workspace, Zoho, Brevo, Amazon SES, …).
  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  /** true = implicit TLS (port 465). false = STARTTLS, which is then required (port 587). */
  SMTP_SECURE: bool,
  SMTP_USER: optionalString,
  SMTP_PASSWORD: optionalString,
  EMAIL_FROM: z.string().default("FLAMES <no-reply@example.invalid>"),
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  ELIGIBILITY_PROVIDER: z.enum(["dev_self_declaration", "manual_review"]).default("manual_review"),
  LAUNCH_ELIGIBILITY_APPROVED: bool,
  // Staff test personas: synthetic DEMO profiles (pnpm personas) that only staff accounts can
  // see, and that admins can act as from /admin. Real members never see or hear from them.
  STAFF_TEST_PERSONAS: bool,
  REALTIME_PROVIDER: z.enum(["dev", "ably"]).default("dev"),
  ABLY_API_KEY: optionalString,
  STORAGE_PROVIDER: z.enum(["local", "r2", "s3"]).default("local"),
  // Any S3-compatible private bucket (Neon Object Storage, AWS S3, MinIO, …). Deliberately not
  // the AWS_* names: those belong to the AWS account used for verification.
  S3_ENDPOINT: z
    .url()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  S3_REGION: optionalString,
  S3_BUCKET: optionalString,
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false", ""])
    .optional()
    .transform((v) => v !== "false"),
  STORAGE_SIGNING_SECRET: z.string().min(32),
  R2_ACCOUNT_ID: optionalString,
  R2_ACCESS_KEY_ID: optionalString,
  R2_SECRET_ACCESS_KEY: optionalString,
  R2_BUCKET: optionalString,
  VERIFICATION_PROVIDER: z.enum(["mock", "aws"]).default("mock"),
  AWS_REGION: optionalString,
  // Region for Rekognition (liveness, face compare, image moderation). Separate from AWS_REGION
  // because Vercel sets AWS_REGION to the function's own region. Face Liveness is only offered
  // in some regions (e.g. ap-south-1 Mumbai); see docs/DEPLOYMENT.md.
  REKOGNITION_REGION: optionalString,
  AWS_ROLE_ARN: optionalString,
  AWS_LIVENESS_CLIENT_ROLE_ARN: optionalString,
  FACE_SIMILARITY_THRESHOLD: z.coerce.number().min(80).max(100).default(95),
  LIVENESS_CONFIDENCE_THRESHOLD: z.coerce.number().min(50).max(100).default(85),
  VAPID_PUBLIC_KEY: optionalString,
  VAPID_PRIVATE_KEY: optionalString,
  VAPID_SUBJECT: optionalString,
  SENTRY_DSN: optionalString,
  ENABLE_CANNABIS_PREFERENCES: bool,
  FEATURE_DOUBLE_DATES: bool,
  FEATURE_MISSED_CONNECTIONS: bool,
  FEATURE_FLAMES_GAME: bool,
  // Chat images: uploads are decoded, stripped of metadata and scanned before anyone sees them.
  FEATURE_CHAT_IMAGES: bool,
  IMAGE_MODERATION_PROVIDER: z.enum(["mock", "aws"]).default("mock"),
  IMAGE_MODERATION_MIN_CONFIDENCE: z.coerce.number().min(40).max(99).default(60),
  // GIFs: searched server-side and proxied, so the provider never sees members' IPs or cookies.
  FEATURE_GIFS: bool,
  GIF_PROVIDER: z.enum(["dev", "giphy"]).default("dev"),
  GIPHY_API_KEY: optionalString,
  GIF_CONTENT_RATING: z.enum(["g", "pg"]).default("g"),
  // Retention (days). Unset = keep. The schedule is an owner/legal decision (see DECISIONS.md);
  // these switches only make an agreed schedule enforceable by the maintenance cron.
  RETENTION_NOTIFICATIONS_DAYS: days(7),
  RETENTION_CLOSED_CHAT_DAYS: days(7),
  RETENTION_ENDED_HANGOUT_CHAT_DAYS: days(7),
  RETENTION_RESOLVED_REPORT_EVIDENCE_DAYS: days(30),
  RETENTION_AUDIT_LOG_DAYS: days(180),
  RETENTION_VERIFICATION_SESSION_DAYS: days(1),
  CRUSH_MAX_ACTIVE: z.coerce.number().int().min(1).max(20).default(5),
});

export type ServerEnv = z.infer<typeof schema>;

export class ConfigError extends Error {
  override name = "ConfigError";
}

/**
 * Validates configuration and fails closed in production: demo mode and every local
 * substitute adapter are rejected, and real provider credentials are required.
 */
export function parseEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`Invalid environment configuration: ${issues}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production") {
    const problems: string[] = [];
    if (env.DEMO_MODE) problems.push("DEMO_MODE must be false in production");
    if (env.EMAIL_PROVIDER === "dev")
      problems.push("EMAIL_PROVIDER=dev is not allowed in production");
    if (env.STORAGE_PROVIDER === "local")
      problems.push("STORAGE_PROVIDER=local is not allowed in production");
    if (env.VERIFICATION_PROVIDER === "mock")
      problems.push("VERIFICATION_PROVIDER=mock is not allowed in production");
    if (env.REALTIME_PROVIDER === "dev")
      problems.push("REALTIME_PROVIDER=dev is not allowed in production");
    if (env.ELIGIBILITY_PROVIDER === "dev_self_declaration")
      problems.push("ELIGIBILITY_PROVIDER=dev_self_declaration is not allowed in production");
    if (env.EMAIL_PROVIDER === "resend" && !env.EMAIL_PROVIDER_API_KEY)
      problems.push("EMAIL_PROVIDER_API_KEY is required");
    if (env.EMAIL_PROVIDER === "smtp" && !(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD))
      problems.push("SMTP_HOST, SMTP_USER and SMTP_PASSWORD are required for EMAIL_PROVIDER=smtp");
    if (/example\.invalid/.test(env.EMAIL_FROM))
      problems.push("EMAIL_FROM must be a real sender address");
    if (
      env.STORAGE_PROVIDER === "r2" &&
      !(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET)
    )
      problems.push("R2_* credentials are required");
    if (
      env.STORAGE_PROVIDER === "s3" &&
      !(
        env.S3_ENDPOINT &&
        env.S3_REGION &&
        env.S3_BUCKET &&
        env.S3_ACCESS_KEY_ID &&
        env.S3_SECRET_ACCESS_KEY
      )
    )
      problems.push("S3_ENDPOINT, S3_REGION, S3_BUCKET and S3_* credentials are required");
    if (env.STORAGE_PROVIDER === "s3" && env.S3_ENDPOINT && !env.S3_ENDPOINT.startsWith("https://"))
      problems.push("S3_ENDPOINT must use https in production");
    if (env.VERIFICATION_PROVIDER === "aws" && !(env.REKOGNITION_REGION ?? env.AWS_REGION))
      problems.push("REKOGNITION_REGION is required");
    if (env.VERIFICATION_PROVIDER === "aws" && !env.AWS_LIVENESS_CLIENT_ROLE_ARN)
      problems.push("AWS_LIVENESS_CLIENT_ROLE_ARN is required");
    if (env.REALTIME_PROVIDER === "ably" && !env.ABLY_API_KEY)
      problems.push("ABLY_API_KEY is required");
    if (env.FEATURE_CHAT_IMAGES && env.IMAGE_MODERATION_PROVIDER === "mock")
      problems.push("FEATURE_CHAT_IMAGES requires IMAGE_MODERATION_PROVIDER=aws in production");
    if (
      env.FEATURE_CHAT_IMAGES &&
      env.IMAGE_MODERATION_PROVIDER === "aws" &&
      !(env.REKOGNITION_REGION ?? env.AWS_REGION)
    )
      problems.push("REKOGNITION_REGION is required for image moderation");
    if (env.FEATURE_GIFS && env.GIF_PROVIDER === "dev")
      problems.push("FEATURE_GIFS requires a real GIF_PROVIDER in production");
    if (env.FEATURE_GIFS && env.GIF_PROVIDER === "giphy" && !env.GIPHY_API_KEY)
      problems.push("GIPHY_API_KEY is required");
    if (problems.length) throw new ConfigError(`Refusing to start: ${problems.join("; ")}`);
  } else if (!env.DEMO_MODE) {
    // Outside production, local substitutes are only allowed in explicit demo/test mode.
    const local =
      env.EMAIL_PROVIDER === "dev" ||
      env.STORAGE_PROVIDER === "local" ||
      env.VERIFICATION_PROVIDER === "mock" ||
      env.ELIGIBILITY_PROVIDER === "dev_self_declaration" ||
      (env.FEATURE_CHAT_IMAGES && env.IMAGE_MODERATION_PROVIDER === "mock") ||
      (env.FEATURE_GIFS && env.GIF_PROVIDER === "dev");
    if (local && env.NODE_ENV !== "test")
      throw new ConfigError("Local substitute adapters require DEMO_MODE=true");
  }
  return env;
}

let cached: ServerEnv | undefined;
export function env(): ServerEnv {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Test helper: reset cached env after mutating process.env. */
export function resetEnvCache() {
  cached = undefined;
}

/** Region for every Rekognition call. Liveness sessions must be read in the region that made them. */
export function rekognitionRegion() {
  const e = env();
  return e.REKOGNITION_REGION ?? e.AWS_REGION;
}

export function isProduction() {
  return env().NODE_ENV === "production";
}

/** Whether real students may be granted discovery access at all. */
export function launchGateOpen(): boolean {
  const e = env();
  if (e.NODE_ENV !== "production") return true; // closed dev/test sandbox with synthetic data
  return e.LAUNCH_ELIGIBILITY_APPROVED === true;
}
