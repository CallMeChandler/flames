"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { authClient } from "@/lib/auth/client";
import { Mark } from "@/components/brand/mark";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

/** Shown when a signed-in member can't use community features. Never a dead end. */
export function Gate({ reason, message }: { reason: string; message: string }) {
  const router = useRouter();
  const toast = useToast();
  const [appeal, setAppeal] = useState("");
  const [busy, setBusy] = useState(false);
  const title =
    reason === "ACCOUNT_PAUSED"
      ? "Your account is paused."
      : reason === "ACCOUNT_SUSPENDED"
        ? "Your account is suspended."
        : reason === "PHOTO_UNVERIFIED"
          ? "Verify your photos to continue."
          : reason === "LAUNCH_GATE_CLOSED"
            ? "Not open yet."
            : reason.endsWith("_DENIED") || reason === "UNDERAGE"
              ? "We can't give you access."
              : "You're in the queue.";
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    try {
      await api("/api/account", { body: { action, ...extra } });
      if (action === "appeal") {
        toast("Appeal sent. We'll be in touch.", "success");
        setAppeal("");
      } else router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      id="main"
      className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6"
    >
      <Mark size={48} />
      <h1 className="display mt-6 text-4xl font-semibold">{title}</h1>
      <p className="text-ink-2 mt-3 text-lg">{message}</p>
      <div className="mt-8 space-y-3">
        {reason === "ACCOUNT_PAUSED" ? (
          <Button size="lg" block loading={busy} onClick={() => act("resume")}>
            Resume my account
          </Button>
        ) : null}
        {reason === "PHOTO_UNVERIFIED" ? (
          <Button size="lg" block onClick={() => router.push("/settings/photos")}>
            Go to photo verification
          </Button>
        ) : null}
        {reason === "ACCOUNT_SUSPENDED" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act("appeal", { body: appeal });
            }}
            className="space-y-3"
          >
            <Field label="Request a review" hint="Tell us what happened (at least 20 characters).">
              {(p) => (
                <Textarea
                  {...p}
                  value={appeal}
                  onChange={(e) => setAppeal(e.target.value)}
                  maxLength={2000}
                />
              )}
            </Field>
            <Button type="submit" block loading={busy} disabled={appeal.trim().length < 20}>
              Send appeal
            </Button>
          </form>
        ) : null}
        <Button variant="secondary" block onClick={() => router.push("/settings")}>
          Settings & account
        </Button>
        <Button
          variant="ghost"
          block
          onClick={async () => {
            await authClient.signOut();
            router.replace("/");
          }}
        >
          Sign out
        </Button>
      </div>
    </main>
  );
}
