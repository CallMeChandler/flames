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
  readonly name: "local" | "r2" | "s3";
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

/**
 * Private bucket over the S3 API (presigned URLs, short TTL, no public access). Used for
 * Cloudflare R2 and for any S3-compatible store such as Neon Object Storage.
 */
function s3Adapter(
  name: "r2" | "s3",
  client: () => S3Client,
  bucket: () => string,
): StorageAdapter {
  return {
    name,
    async uploadUrl(key, mimeType, ttl) {
      return getSignedUrl(
        client(),
        new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: mimeType }),
        { expiresIn: ttl },
      );
    },
    async readUrl(key, ttl) {
      return getSignedUrl(
        client(),
        new GetObjectCommand({
          Bucket: bucket(),
          Key: key,
          ResponseCacheControl: "private, max-age=300",
        }),
        { expiresIn: ttl },
      );
    },
    async get(key) {
      try {
        const out = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
        const bytes = await out.Body?.transformToByteArray();
        return bytes ? Buffer.from(bytes) : null;
      } catch {
        return null;
      }
    },
    async put(key, bytes, mimeType) {
      await client().send(
        new PutObjectCommand({ Bucket: bucket(), Key: key, Body: bytes, ContentType: mimeType }),
      );
    },
    async delete(key) {
      await client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
    },
  };
}

let r2Client: S3Client | undefined;
const r2Adapter = s3Adapter(
  "r2",
  () => {
    const e = env();
    r2Client ??= new S3Client({
      region: "auto",
      endpoint: `https://${e.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: e.R2_ACCESS_KEY_ID!, secretAccessKey: e.R2_SECRET_ACCESS_KEY! },
    });
    return r2Client;
  },
  () => env().R2_BUCKET!,
);

let s3Client: S3Client | undefined;
const genericS3Adapter = s3Adapter(
  "s3",
  () => {
    const e = env();
    // Credentials are passed explicitly so the SDK never falls back to the AWS_* chain.
    s3Client ??= new S3Client({
      region: e.S3_REGION,
      endpoint: e.S3_ENDPOINT,
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY! },
    });
    return s3Client;
  },
  () => env().S3_BUCKET!,
);

export function storage(): StorageAdapter {
  const p = env().STORAGE_PROVIDER;
  return p === "r2" ? r2Adapter : p === "s3" ? genericS3Adapter : localAdapter;
}

export const READ_URL_TTL = 300;
export const UPLOAD_URL_TTL = 300;
