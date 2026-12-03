import "server-only";
import { randomUUID } from "node:crypto";
import {
  RekognitionClient,
  CreateFaceLivenessSessionCommand,
  GetFaceLivenessSessionResultsCommand,
  CompareFacesCommand,
  DetectFacesCommand,
} from "@aws-sdk/client-rekognition";
import { STSClient, AssumeRoleCommand } from "@aws-sdk/client-sts";
import sharp from "sharp";
import { env, rekognitionRegion } from "@/lib/env";
import { db } from "@/lib/db";

export type LivenessResult = {
  status: "CREATED" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "EXPIRED";
  confidence: number | null;
  /** Reference frame bytes, held in memory only for the duration of verification. */
  referenceImage: Buffer | null;
  /** Provider retry hints for low scores (e.g. LOW_LIGHTING_DETECTED). Codes only, no images. */
  feedback: string[];
};

export type FaceComparison = { faceCount: number; similarity: number | null };

export type ClientLivenessConfig =
  | {
      provider: "aws";
      region: string;
      credentials: {
        accessKeyId: string;
        secretAccessKey: string;
        sessionToken: string;
        expiration: string;
      };
    }
  | { provider: "mock" };

export interface VerificationProvider {
  readonly name: "aws" | "mock";
  createLivenessSession(): Promise<{ sessionId: string; expiresAt: Date }>;
  clientConfig(): Promise<ClientLivenessConfig>;
  getLivenessResult(sessionId: string): Promise<LivenessResult>;
  /** Count faces in `photo` and compare the single face (if exactly one) against `reference`. */
  compare(reference: Buffer, photo: Buffer): Promise<FaceComparison>;
}

// ─────────────── AWS Rekognition Face Liveness + CompareFaces ───────────────
let rek: RekognitionClient | undefined;
function rekognition() {
  rek ??= new RekognitionClient({ region: rekognitionRegion() });
  return rek;
}

const awsProvider: VerificationProvider = {
  name: "aws",
  async createLivenessSession() {
    // No OutputConfig: AWS does not persist reference/audit images to S3 for us.
    const out = await rekognition().send(
      new CreateFaceLivenessSessionCommand({ Settings: { AuditImagesLimit: 0 } }),
    );
    if (!out.SessionId) throw new Error("liveness session not created");
    // Sessions must be started within ~3 minutes (AWS docs); keep a conservative server expiry.
    return { sessionId: out.SessionId, expiresAt: new Date(Date.now() + 3 * 60 * 1000) };
  },
  async clientConfig() {
    const e = env();
    if (!e.AWS_LIVENESS_CLIENT_ROLE_ARN)
      throw new Error("AWS_LIVENESS_CLIENT_ROLE_ARN not configured");
    // Short-lived credentials scoped to StartFaceLivenessSession only (session policy narrows role).
    const sts = new STSClient({ region: rekognitionRegion() });
    const out = await sts.send(
      new AssumeRoleCommand({
        RoleArn: e.AWS_LIVENESS_CLIENT_ROLE_ARN,
        RoleSessionName: `liveness-${randomUUID().slice(0, 8)}`,
        DurationSeconds: 900,
        Policy: JSON.stringify({
          Version: "2012-10-17",
          Statement: [
            { Effect: "Allow", Action: ["rekognition:StartFaceLivenessSession"], Resource: "*" },
          ],
        }),
      }),
    );
    const c = out.Credentials;
    if (!c?.AccessKeyId || !c.SecretAccessKey || !c.SessionToken || !c.Expiration)
      throw new Error("no credentials");
    return {
      provider: "aws",
      region: rekognitionRegion()!,
      credentials: {
        accessKeyId: c.AccessKeyId,
        secretAccessKey: c.SecretAccessKey,
        sessionToken: c.SessionToken,
        expiration: c.Expiration.toISOString(),
      },
    };
  },
  async getLivenessResult(sessionId) {
    const out = await rekognition().send(
      new GetFaceLivenessSessionResultsCommand({ SessionId: sessionId }),
    );
    const bytes = out.ReferenceImage?.Bytes;
    return {
      status: (out.Status ?? "FAILED") as LivenessResult["status"],
      confidence: out.Confidence ?? null,
      referenceImage: bytes ? Buffer.from(bytes) : null,
      feedback: (out.Feedback ?? [])
        .map((f) => f.Code)
        .filter((c): c is NonNullable<typeof c> => !!c),
    };
  },
  async compare(reference, stored) {
    // Rekognition accepts only JPEG/PNG; stored photos are WebP. Convert in memory only.
    const photo = await sharp(stored).jpeg({ quality: 90 }).toBuffer();
    const faces = await rekognition().send(
      new DetectFacesCommand({ Image: { Bytes: photo }, Attributes: ["DEFAULT"] }),
    );
    const faceCount = faces.FaceDetails?.length ?? 0;
    if (faceCount !== 1) return { faceCount, similarity: null };
    const out = await rekognition().send(
      new CompareFacesCommand({
        SourceImage: { Bytes: reference },
        TargetImage: { Bytes: photo },
        SimilarityThreshold: 0,
      }),
    );
    const best = Math.max(0, ...(out.FaceMatches ?? []).map((m) => m.Similarity ?? 0));
    return { faceCount, similarity: best };
  },
};

// ─────────────── MOCK — demo/test only, clearly labelled, rejected in production ───────────────
/**
 * The mock provider simulates the liveness flow. The outcome is chosen explicitly in the
 * development UI ("Simulate pass/fail") and recorded server-side; photo comparison returns a
 * deterministic result based on a marker in the dev upload (see tests). It never runs in
 * production: env validation refuses VERIFICATION_PROVIDER=mock when NODE_ENV=production.
 */
const mockProvider: VerificationProvider = {
  name: "mock",
  async createLivenessSession() {
    return { sessionId: `mock_${randomUUID()}`, expiresAt: new Date(Date.now() + 10 * 60 * 1000) };
  },
  async clientConfig() {
    return { provider: "mock" };
  },
  async getLivenessResult(sessionId) {
    const s = await db.verificationSession.findUnique({ where: { providerSessionId: sessionId } });
    const sim = (s?.outcome as { mockSimulated?: "pass" | "fail" } | null)?.mockSimulated;
    if (!sim)
      return { status: "IN_PROGRESS", confidence: null, referenceImage: null, feedback: [] };
    return sim === "pass"
      ? {
          status: "SUCCEEDED",
          confidence: 99,
          referenceImage: Buffer.from("mock-reference"),
          feedback: [],
        }
      : {
          status: "SUCCEEDED",
          confidence: 12,
          referenceImage: Buffer.from("mock-reference"),
          feedback: ["LOW_LIGHTING_DETECTED"],
        };
  },
  async compare(_reference, photo) {
    // Deterministic test hooks keyed on the sanitized image width (last digit):
    //   …1 → no face (non-face photo), …2 → two faces (group photo), …3 → different person,
    //   …9 → the provider errors (exercises the retryable-failure path).
    // Anything else is treated as a single matching face.
    const { width = 0 } = await sharp(photo).metadata();
    const d = width % 10;
    if (d === 1) return { faceCount: 0, similarity: null };
    if (d === 2) return { faceCount: 2, similarity: null };
    if (d === 3) return { faceCount: 1, similarity: 41 };
    if (d === 9) throw Object.assign(new Error("simulated"), { name: "MockProviderError" });
    return { faceCount: 1, similarity: 99 };
  },
};

export function verificationProvider(): VerificationProvider {
  const e = env();
  if (e.VERIFICATION_PROVIDER === "aws") return awsProvider;
  if (e.NODE_ENV === "production")
    throw new Error("mock verification provider is disabled in production");
  return mockProvider;
}
