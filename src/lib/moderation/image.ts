import "server-only";
import { DetectModerationLabelsCommand, RekognitionClient } from "@aws-sdk/client-rekognition";
import sharp from "sharp";
import { env, rekognitionRegion } from "@/lib/env";

/**
 * Automated image screening for chat attachments. The verdict is binary and fails closed:
 * anything the provider flags in a blocked category, and any provider error, means the image is
 * not delivered. Labels are used only to decide; they are not stored with the image.
 *
 * NOTE: label-based screening does not detect known child-abuse material by hash. A hash-matching
 * service (e.g. a PhotoDNA-style programme) is a launch requirement recorded in docs/DECISIONS.md.
 */
export type ImageVerdict = { verdict: "CLEAN" | "REJECTED"; reasons: string[] };

export interface ImageModerationProvider {
  readonly name: "aws" | "mock";
  scan(bytes: Buffer): Promise<ImageVerdict>;
}

/**
 * Proposed default policy (owner to confirm): block sexual content, violence/gore, hate symbols
 * and drug-related imagery. Swimwear, alcohol, tobacco and gambling labels are allowed.
 * Matched against both the label and its parent so both AWS taxonomies (v6 and v7) work.
 */
const BLOCKED = [
  /explicit/i,
  /nudity/i,
  /sexual/i,
  /violence/i,
  /graphic/i,
  /gore/i,
  /visually disturbing/i,
  /self.?harm/i,
  /hate symbol/i,
  /extremis/i,
  /drug/i,
  /pills/i,
  /paraphernalia/i,
];

export function blockedLabels(
  labels: { Name?: string; ParentName?: string; Confidence?: number }[],
  minConfidence: number,
) {
  const hits = new Set<string>();
  for (const l of labels) {
    if ((l.Confidence ?? 0) < minConfidence) continue;
    const names = [l.Name ?? "", l.ParentName ?? ""];
    if (names.some((n) => BLOCKED.some((re) => re.test(n)))) hits.add(l.ParentName || l.Name!);
  }
  return [...hits];
}

let rek: RekognitionClient | undefined;
const awsProvider: ImageModerationProvider = {
  name: "aws",
  async scan(bytes) {
    rek ??= new RekognitionClient({ region: rekognitionRegion() });
    const min = env().IMAGE_MODERATION_MIN_CONFIDENCE;
    // Rekognition accepts JPEG/PNG only; our sanitized images are WebP.
    const jpeg = await sharp(bytes).jpeg({ quality: 85 }).toBuffer();
    const out = await rek.send(
      new DetectModerationLabelsCommand({ Image: { Bytes: jpeg }, MinConfidence: min }),
    );
    const reasons = blockedLabels(out.ModerationLabels ?? [], min);
    return { verdict: reasons.length ? "REJECTED" : "CLEAN", reasons };
  },
};

/**
 * LOCAL DEVELOPMENT SUBSTITUTE. Deterministic so tests and manual QA can exercise both paths:
 * images whose (sanitized) width ends in 7 are rejected, everything else passes. It does not
 * look at the content at all and is refused in production when chat images are enabled.
 */
const mockProvider: ImageModerationProvider = {
  name: "mock",
  async scan(bytes) {
    const { width } = await sharp(bytes).metadata();
    return (width ?? 0) % 10 === 7
      ? { verdict: "REJECTED", reasons: ["MOCK_REJECT"] }
      : { verdict: "CLEAN", reasons: [] };
  },
};

export function imageModeration(): ImageModerationProvider {
  return env().IMAGE_MODERATION_PROVIDER === "aws" ? awsProvider : mockProvider;
}
