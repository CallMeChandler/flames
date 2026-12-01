import "server-only";
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/lib/env";

export interface StorageAdapter {
  readonly name: "local" | "r2";
  uploadUrl(key: string, mimeType: string, ttlSeconds: number): Promise<string>;
  readUrl(key: string, ttlSeconds: number): Promise<string>;
  get(key: string): Promise<Buffer | null>;
  put(key: string, bytes: Buffer, mimeType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

/** Random, non-guessable object keys. Nothing user-identifying in the path. */
export function newObjectKey(prefix: "quarantine" | "photos" | "attachments", ext = "") {
  return `${prefix}/${randomBytes(18).toString("base64url")}${ext}`;
}

// ── HMAC signing shared by the local adapter's routes ──
function sign(parts: string[]) {
  return createHmac("sha256", env().STORAGE_SIGNING_SECRET)
    .update(parts.join("|"))
    .digest("base64url");
}
export function verifyLocalSignature(op: "get" | "put", key: string, exp: string, sig: string) {
  if (!/^\d+$/.test(exp) || Number(exp) < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(sign([op, key, exp]));
  const got = Buffer.from(sig);
  return expected.length === got.length && timingSafeEqual(expected, got);
}
function signedLocalUrl(op: "get" | "put", key: string, ttl: number) {
  const exp = String(Math.floor(Date.now() / 1000) + ttl);
  const q = new URLSearchParams({ key, exp, sig: sign([op, key, exp]) });
  return `/api/media/local/${op === "get" ? "file" : "upload"}?${q}`;
}

const SAFE_KEY = /^(quarantine|photos|attachments)\/[A-Za-z0-9_-]{16,64}(\.[a-z0-9]{2,5})?$/;
export function isSafeKey(key: string) {
  return SAFE_KEY.test(key);
}

/** LOCAL DEVELOPMENT SUBSTITUTE — files under .local/storage, served via HMAC-signed routes. */
const localAdapter: StorageAdapter = {
  name: "local",
  async uploadUrl(key, _mime, ttl) {
    return signedLocalUrl("put", key, ttl);
  },
  async readUrl(key, ttl) {
    return signedLocalUrl("get", key, ttl);
  },
  async get(key) {
    if (!isSafeKey(key)) return null;
    try {
      return await readFile(path.resolve(".local/storage", key));
    } catch {
      return null;
    }
  },
  async put(key, bytes) {
    if (!isSafeKey(key)) throw new Error("unsafe key");
    const file = path.resolve(".local/storage", key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  },
  async delete(key) {
    if (!isSafeKey(key)) return;
    await rm(path.resolve(".local/storage", key), { force: true });
  },
};

let r2Client: S3Client | undefined;
function r2() {
  const e = env();
  r2Client ??= new S3Client({
    region: "auto",
    endpoint: `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: e.R2_ACCESS_KEY_ID!, secretAccessKey: e.R2_SECRET_ACCESS_KEY! },
  });
  return r2Client;
}

/** Cloudflare R2 (S3-compatible) private bucket. No public bucket access; short-TTL presigned URLs. */
const r2Adapter: StorageAdapter = {
  name: "r2",
  async uploadUrl(key, mimeType, ttl) {
    return getSignedUrl(
      r2(),
      new PutObjectCommand({ Bucket: env().R2_BUCKET, Key: key, ContentType: mimeType }),
      {
        expiresIn: ttl,
      },
    );
  },
  async readUrl(key, ttl) {
    return getSignedUrl(
      r2(),
      new GetObjectCommand({
        Bucket: env().R2_BUCKET,
        Key: key,
        ResponseCacheControl: "private, max-age=300",
      }),
      { expiresIn: ttl },
    );
  },
  async get(key) {
    try {
      const out = await r2().send(new GetObjectCommand({ Bucket: env().R2_BUCKET, Key: key }));
      const bytes = await out.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch {
      return null;
    }
  },
  async put(key, bytes, mimeType) {
    await r2().send(
      new PutObjectCommand({
        Bucket: env().R2_BUCKET,
        Key: key,
        Body: bytes,
        ContentType: mimeType,
      }),
    );
  },
  async delete(key) {
    await r2().send(new DeleteObjectCommand({ Bucket: env().R2_BUCKET, Key: key }));
  },
};

export function storage(): StorageAdapter {
  return env().STORAGE_PROVIDER === "r2" ? r2Adapter : localAdapter;
}

export const READ_URL_TTL = 300;
export const UPLOAD_URL_TTL = 300;
