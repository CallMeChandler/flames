"use client";
import dynamic from "next/dynamic";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";

type ClientConfig =
  | { provider: "mock" }
  | {
      provider: "aws";
      region: string;
      credentials: {
        accessKeyId: string;
        secretAccessKey: string;
        sessionToken: string;
        expiration: string;
      };
    };
type Session = { verificationId: string; sessionId: string; client: ClientConfig };
type Result = {
  status: "PASSED" | "FAILED" | "REVIEW_REQUIRED";
  reason: string | null;
  photos: { photoId: string; outcome: string }[];
  tips?: string[];
};

/** Plain-language versions of the provider's retry hints. */
const TIPS: Record<string, string> = {
  LOW_LIGHTING_DETECTED: "Find brighter, even light — face a window or a lamp.",
  HIGH_LIGHTING_DETECTED:
    "Too much light behind or on you — avoid direct sun and bright backlight.",
  FACE_NOT_VISIBLE: "Keep your whole face inside the oval the entire time.",
  FACE_NOT_ALIGNED: "Hold the phone at eye level and look straight at the screen.",
  FACE_OBSTRUCTION_DETECTED: "Remove anything covering your face: mask, sunglasses, hands or hair.",
  EYES_CLOSED_DETECTED: "Keep your eyes open and look at the screen.",
  LOW_VIDEO_QUALITY_DETECTED: "Wipe the camera lens and try on a stronger connection.",
};

const AwsLiveness = dynamic(() => import("./aws-liveness").then((m) => m.AwsLiveness), {
  ssr: false,
  loading: () => <p className="text-ink-2 text-sm">Loading camera check…</p>,
});

export function VerifyFlow({ onPassed }: { onPassed?: () => void }) {
  const [stage, setStage] = useState<"consent" | "live" | "checking" | "result">("consent");
  const [session, setSession] = useState<Session | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();

  async function begin() {
    setBusy(true);
    try {
      await api("/api/verification/consent", { body: {} });
      const s = await api<Session>("/api/verification/session", { body: {} });
      setSession(s);
      setStage("live");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't start verification", "error");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!session) return;
    setStage("checking");
    try {
      const r = await api<Result>("/api/verification/result", {
        body: { verificationId: session.verificationId },
      });
      setResult(r);
      setStage("result");
      qc.invalidateQueries({ queryKey: ["photos"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      if (r.status === "PASSED") onPassed?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Verification failed", "error");
      setStage("live");
    }
  }

  if (stage === "consent")
    return (
      <div className="space-y-5">
        <Card className="text-ink-2 space-y-3 text-[15px] leading-relaxed">
          <h3 className="text-ink text-base font-semibold">Before you start</h3>
          <p>
            We&apos;ll ask you to look into your camera for a few seconds. A liveness check confirms
            it&apos;s a real person, then compares a single reference frame with your profile
            photos.
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Processed by Amazon Web Services (Rekognition) on our behalf.</li>
            <li>
              We don&apos;t keep the video, the reference frame or any face template. Only the
              pass/fail outcome is stored.
            </li>
            <li>We only compare against your own photos — never against other people.</li>
            <li>This verifies your photos are you. It doesn&apos;t verify age or enrollment.</li>
            <li>If it gets it wrong, you can retry or ask for a human review.</li>
          </ul>
        </Card>
        <Button size="lg" block loading={busy} onClick={begin}>
          I agree — start check
        </Button>
      </div>
    );

  if (stage === "live" && session)
    return session.client.provider === "aws" ? (
      <AwsLiveness
        sessionId={session.sessionId}
        config={session.client}
        onComplete={finish}
        onError={(m) => toast(m, "error")}
      />
    ) : (
      <MockLiveness verificationId={session.verificationId} onDone={finish} />
    );

  if (stage === "checking")
    return (
      <div role="status" aria-live="polite" className="py-12 text-center">
        <div
          className="border-coral mx-auto size-12 animate-spin rounded-full border-4 border-r-transparent"
          aria-hidden
        />
        <p className="mt-4 font-medium">Comparing with your photos…</p>
      </div>
    );

  if (stage === "result" && result)
    return (
      <div role="status" aria-live="polite" className="space-y-4">
        {result.status === "PASSED" ? (
          <Card>
            <p className="display text-2xl font-semibold">You&apos;re Photo Verified.</p>
            <p className="text-ink-2 mt-1">Your matching photos are now approved.</p>
          </Card>
        ) : result.status === "REVIEW_REQUIRED" ? (
          <Card>
            <p className="font-semibold">A person will review your photos.</p>
            <p className="text-ink-2 mt-1 text-sm">
              None of your photos showed a single clear face. Add a clear solo photo to verify right
              away.
            </p>
          </Card>
        ) : (
          <Card>
            <p className="font-semibold">That didn&apos;t work.</p>
            <p className="text-ink-2 mt-1 text-sm">
              {result.reason === "LIVENESS" || !result.photos.length
                ? "The live check didn't pass. This is usually lighting or framing, not you."
                : "Your live check passed, but none of your photos matched it. Add a clear, recent solo photo and try again."}
            </p>
            {result.reason === "LIVENESS" ? (
              <ul className="text-ink-2 mt-3 list-disc space-y-1 pl-5 text-sm">
                {(result.tips?.length ? result.tips : ["LOW_LIGHTING_DETECTED", "FACE_NOT_VISIBLE"])
                  .map((c) => TIPS[c])
                  .filter(Boolean)
                  .map((t) => (
                    <li key={t}>{t}</li>
                  ))}
              </ul>
            ) : null}
          </Card>
        )}
        {result.status !== "PASSED" ? (
          <Button variant="secondary" block onClick={() => setStage("consent")}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  return null;
}

/**
 * DEVELOPMENT SIMULATOR — shown only when the server uses the mock provider (never in
 * production). Optionally previews the camera to exercise permission/denial handling.
 */
function MockLiveness({ verificationId, onDone }: { verificationId: string; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<"idle" | "on" | "denied" | "unsupported">("idle");
  useEffect(() => {
    const v = video.current;
    return () => {
      (v?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function camera() {
    if (!navigator.mediaDevices?.getUserMedia) return setCam("unsupported");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (video.current) video.current.srcObject = s;
      setCam("on");
    } catch {
      setCam("denied");
    }
  }
  async function simulate(outcome: "pass" | "fail") {
    await api("/api/verification/mock", { body: { verificationId, outcome } });
    (video.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    onDone();
  }
  return (
    <div className="space-y-4">
      <div className="border-line-strong rounded-2xl border-2 border-dashed p-4">
        <p className="text-coral-ink font-mono text-xs font-semibold tracking-wider uppercase">
          Development simulator · not a real check
        </p>
        <p className="text-ink-2 mt-1 text-sm">
          The mock provider is active. Real AWS Face Liveness runs here when configured.
        </p>
      </div>
      <div className="bg-surface-2 ring-coral/40 relative mx-auto aspect-square w-56 overflow-hidden rounded-full ring-4">
        <video
          ref={video}
          autoPlay
          playsInline
          muted
          className="size-full scale-x-[-1] object-cover"
        />
        {cam !== "on" ? (
          <div className="text-ink-2 absolute inset-0 grid place-items-center p-6 text-center text-sm">
            {cam === "denied"
              ? "Camera access was denied. Enable it in your browser settings, then try again."
              : cam === "unsupported"
                ? "This browser can't access a camera."
                : "Camera preview (optional in dev)"}
          </div>
        ) : null}
      </div>
      {cam !== "on" ? (
        <Button variant="secondary" block onClick={camera}>
          {cam === "denied" ? "Try camera again" : "Preview camera"}
        </Button>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={() => simulate("pass")}>Simulate pass</Button>
        <Button variant="secondary" onClick={() => simulate("fail")}>
          Simulate fail
        </Button>
      </div>
    </div>
  );
}
