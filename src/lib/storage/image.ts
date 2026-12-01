import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

export type SanitizedImage = {
  bytes: Buffer;
  width: number;
  height: number;
  hash: string;
  mimeType: "image/webp";
};

/**
 * Validates by decoding (not by trusting the declared MIME type), applies orientation, caps
 * dimensions and re-encodes to WebP. Re-encoding drops EXIF/GPS/XMP metadata.
 */
export async function sanitizeImage(input: Buffer): Promise<SanitizedImage> {
  if (input.byteLength === 0 || input.byteLength > MAX_UPLOAD_BYTES) throw new Error("IMAGE_SIZE");
  const img = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
  const meta = await img.metadata();
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new Error("IMAGE_FORMAT");
  if (!meta.width || !meta.height || meta.width < 200 || meta.height < 200)
    throw new Error("IMAGE_DIMENSIONS");
  const { data, info } = await img
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return {
    bytes: data,
    width: info.width,
    height: info.height,
    hash: createHash("sha256").update(data).digest("hex"),
    mimeType: "image/webp",
  };
}
