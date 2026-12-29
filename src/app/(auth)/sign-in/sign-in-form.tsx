"use client";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function SignInForm({ demo }: { demo: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  async function sendCode(e?: React.FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    setError(null);
    // Read the field itself, not only React state: text typed before the page finished loading
    // (slow phones, Safari) is in the input but never reached onChange.
    const typed = e ? String(new FormData(e.currentTarget).get("email") ?? "") : "";
    const value = (typed || email).trim().toLowerCase();
    if (value !== email) setEmail(value);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return setError("Enter a valid email address");
    setBusy(true);
    const { error } = await authClient.emailOtp.sendVerificationOtp({
      email: value,
      type: "sign-in",
    });
    setBusy(false);
    if (error)
      return setError(
        error.status === 429
          ? "Too many attempts. Please wait a few minutes."
          : "We couldn't send a code. Try again.",
      );
    setStep("code");
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code");
    setBusy(true);
    const { error } = await authClient.signIn.emailOtp({
      email: email.trim().toLowerCase(),
      otp: code,
    });
    if (error) {
      setBusy(false);
      return setError(
        error.status === 429
          ? "Too many attempts. Please wait."
          : "That code isn't right or has expired.",
      );
    }
    router.replace("/app");
  }

  return (
    <AnimatePresence mode="wait">
      {step === "email" ? (
        <motion.form
          key="email"
          onSubmit={sendCode}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="space-y-6"
          noValidate
        >
          <div>
            <h1 className="display text-[2.9rem] leading-none">Sign in or join</h1>
            <p className="text-ink-2 mt-2">
              Use any personal email. We&apos;ll send you a 6-digit code, so there&apos;s no
              password to remember and no college ID to dig out.
            </p>
          </div>
          <Field label="Email" error={error}>
            {(p) => (
              <Input
                {...p}
                type="email"
                name="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" size="lg" block loading={busy}>
            Send code
          </Button>
          <p className="text-ink-3 text-center text-xs">
            FLAMES is for adults aged 18+. By continuing you agree to our community guidelines and
            privacy notice.
          </p>
          {demo ? (
            <p className="bg-surface shadow-soft text-ink-2 rounded-2xl p-4 text-sm">
              <strong className="text-ink">Demo mode.</strong> Codes are caught on this computer.
              Open{" "}
              <a className="text-pen font-medium underline" href="/dev/mailbox" target="_blank">
                the dev mailbox
              </a>
              . Try a synthetic account like{" "}
              <code className="font-mono">ira.demo@example.test</code>.
            </p>
          ) : null}
        </motion.form>
      ) : (
        <motion.form
          key="code"
          onSubmit={verify}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="space-y-6"
          noValidate
        >
          <div>
            <h1 className="display text-[2.9rem] leading-none">Check your inbox.</h1>
            <p className="text-ink-2 mt-2">
              We sent a code to <strong className="text-ink">{email}</strong>. It expires in 10
              minutes.
            </p>
          </div>
          <Field label="6-digit code" error={error}>
            {(p) => (
              <Input
                {...p}
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="hand text-pen h-16 text-center text-4xl font-bold tracking-[0.4em]"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            )}
          </Field>
          <Button type="submit" size="lg" block loading={busy}>
            Continue
          </Button>
          <div className="flex justify-between text-sm">
            <button
              type="button"
              className="tap text-ink-2 hover:text-ink font-medium"
              onClick={() => {
                setStep("email");
                setCode("");
                setError(null);
              }}
            >
              Change email
            </button>
            <button
              type="button"
              className="tap text-pen font-medium"
              onClick={() => sendCode()}
              disabled={busy}
            >
              Resend code
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
