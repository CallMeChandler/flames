import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const prodOk = {
  NODE_ENV: "production",
  DEMO_MODE: "false",
  APP_URL: "https://flames.example",
  DATABASE_URL: "postgresql://x",
  BETTER_AUTH_SECRET: "x".repeat(40),
  STORAGE_SIGNING_SECRET: "y".repeat(40),
  EMAIL_PROVIDER: "resend",
  EMAIL_PROVIDER_API_KEY: "k",
  EMAIL_FROM: "FLAMES <no-reply@flames.example>",
  STORAGE_PROVIDER: "r2",
  R2_ACCOUNT_ID: "a",
  R2_ACCESS_KEY_ID: "b",
  R2_SECRET_ACCESS_KEY: "c",
  R2_BUCKET: "d",
  VERIFICATION_PROVIDER: "aws",
  REKOGNITION_REGION: "ap-south-1",
  AWS_LIVENESS_CLIENT_ROLE_ARN: "arn:aws:iam::123456789012:role/flames-liveness-client",
  REALTIME_PROVIDER: "ably",
  ABLY_API_KEY: "k",
  ELIGIBILITY_PROVIDER: "manual_review",
};

describe("production configuration fails closed", () => {
  it("accepts a complete real-provider configuration", () => {
    expect(() => parseEnv(prodOk)).not.toThrow();
  });
  it.each([
    ["DEMO_MODE", "true"],
    ["EMAIL_PROVIDER", "dev"],
    ["STORAGE_PROVIDER", "local"],
    ["VERIFICATION_PROVIDER", "mock"],
    ["REALTIME_PROVIDER", "dev"],
    ["ELIGIBILITY_PROVIDER", "dev_self_declaration"],
    ["REKOGNITION_REGION", ""],
    ["AWS_LIVENESS_CLIENT_ROLE_ARN", ""],
    ["EMAIL_PROVIDER_API_KEY", ""],
  ])("rejects %s=%s", (k, v) => {
    expect(() => parseEnv({ ...prodOk, [k]: v })).toThrow(/Refusing to start|Invalid/);
  });
  it("requires strong secrets", () => {
    expect(() => parseEnv({ ...prodOk, BETTER_AUTH_SECRET: "short" })).toThrow();
  });
  it("local substitutes need explicit DEMO_MODE outside production", () => {
    expect(() =>
      parseEnv({
        ...prodOk,
        NODE_ENV: "development",
        DEMO_MODE: "false",
        STORAGE_PROVIDER: "local",
      }),
    ).toThrow(/DEMO_MODE/);
  });
  it("chat images need a real scanner, GIFs need a real provider + key", () => {
    expect(() => parseEnv({ ...prodOk, FEATURE_CHAT_IMAGES: "true" })).toThrow(
      /IMAGE_MODERATION_PROVIDER=aws/,
    );
    expect(() =>
      parseEnv({ ...prodOk, FEATURE_CHAT_IMAGES: "true", IMAGE_MODERATION_PROVIDER: "aws" }),
    ).not.toThrow();
    expect(() => parseEnv({ ...prodOk, FEATURE_GIFS: "true" })).toThrow(/GIF_PROVIDER/);
    expect(() => parseEnv({ ...prodOk, FEATURE_GIFS: "true", GIF_PROVIDER: "giphy" })).toThrow(
      /GIPHY_API_KEY/,
    );
    expect(() =>
      parseEnv({ ...prodOk, FEATURE_GIFS: "true", GIF_PROVIDER: "giphy", GIPHY_API_KEY: "k" }),
    ).not.toThrow();
  });
  it("smtp needs host and credentials, and a real sender", () => {
    const smtp = {
      ...prodOk,
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: "smtp.example.com",
      SMTP_USER: "u",
      SMTP_PASSWORD: "p",
    };
    expect(() => parseEnv(smtp)).not.toThrow();
    expect(() => parseEnv({ ...smtp, SMTP_PASSWORD: "" })).toThrow(/SMTP_HOST/);
    expect(() => parseEnv({ ...smtp, EMAIL_FROM: "x <a@example.invalid>" })).toThrow(/EMAIL_FROM/);
  });
  it("generic S3 storage (e.g. Neon) needs endpoint, region, bucket and keys over https", () => {
    const s3 = {
      ...prodOk,
      STORAGE_PROVIDER: "s3",
      S3_ENDPOINT: "https://br-x.storage.example.neon.tech",
      S3_REGION: "ap-southeast-1",
      S3_BUCKET: "flames-media",
      S3_ACCESS_KEY_ID: "a",
      S3_SECRET_ACCESS_KEY: "b",
    };
    expect(() => parseEnv(s3)).not.toThrow();
    expect(parseEnv(s3).S3_FORCE_PATH_STYLE).toBe(true);
    expect(() => parseEnv({ ...s3, S3_BUCKET: "" })).toThrow(/S3_ENDPOINT/);
    expect(() => parseEnv({ ...s3, S3_ENDPOINT: "http://insecure.example" })).toThrow(/https/);
  });
});
