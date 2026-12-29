"use client";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/validation/domain";
import { Logo } from "@/components/brand/mark";
import { LoadingList, ErrorState } from "@/components/ui/states";
import { authClient } from "@/lib/auth/client";
import { cn } from "@/components/ui/cn";
import { PAPER_BG, PAPERS } from "@/components/paper/paper";
import * as S from "./steps";

export type Catalog = {
  prompts: { id: string; text: string; category: string }[];
  interests: { slug: string; label: string; category: string }[];
  hotspots: { id: string; name: string; category: string; isDemo: boolean }[];
  flags: { cannabis: boolean; crushMax: number; verificationProvider: string; demoMode: boolean };
};
export type OwnProfile = {
  profile: null | {
    displayName: string;
    dob: string;
    pronouns: string | null;
    gender: string | null;
    genderSelfDescription: string | null;
    course: string | null;
    branch: string | null;
    graduationYear: number | null;
  };
  modes: {
    mode: string;
    enabled: boolean;
    incognito: boolean;
    seekingGenders: string[];
    ageMin: number;
    ageMax: number;
    intention: string | null;
    dealbreakers: { category: string; exclude: string[] }[];
    dealbreakerUnknown: string;
  }[];
  prompts: { promptId: string; answer: string }[];
  interests: string[];
  hotspotIds: string[];
  lifestyle: {
    category: string;
    value: string | null;
    visibility: string;
    matchingConsent: boolean;
  }[];
};

const TITLES: Record<OnboardingStep | "done", string> = {
  details: "First, the basics",
  modes: "What are you here for?",
  photos: "Tape in some photos",
  verify: "Check it's you",
  prompts: "Answer three questions",
  interests: "What are you into?",
  lifestyle: "Lifestyle",
  preferences: "Who do you want to meet?",
  privacy: "Who can see what",
  done: "Your page is ready",
};

export function Wizard({ initialStep, denied }: { initialStep: string; denied: boolean }) {
  const router = useRouter();
  const start = (ONBOARDING_STEPS as readonly string[]).includes(initialStep)
    ? (initialStep as OnboardingStep)
    : "details";
  const [step, setStep] = useState<OnboardingStep | "done">(start);
  const [dir, setDir] = useState(1);
  const [isDenied, setDenied] = useState(denied);
  const catalog = useQuery({ queryKey: ["catalog"], queryFn: () => api<Catalog>("/api/catalog") });
  const own = useQuery({
    queryKey: ["own-profile"],
    queryFn: () => api<OwnProfile>("/api/profile"),
  });

  const idx = step === "done" ? ONBOARDING_STEPS.length : ONBOARDING_STEPS.indexOf(step);
  const go = (to: OnboardingStep | "done") => {
    setDir(to === "done" || ONBOARDING_STEPS.indexOf(to as OnboardingStep) > idx ? 1 : -1);
    setStep(to);
    own.refetch();
    window.scrollTo({ top: 0 });
  };
  const next = () => go(ONBOARDING_STEPS[idx + 1] ?? "done");
  const back = idx > 0 ? () => go(ONBOARDING_STEPS[idx - 1]!) : undefined;

  if (isDenied) return <S.NotEligible />;

  return (
    <main id="main" className="pt-safe pb-safe mx-auto min-h-dvh max-w-xl px-5">
      <div className="flex items-center justify-between py-5">
        <Logo size={24} />
        <button
          className="tap text-ink-3 hover:text-ink text-sm font-medium"
          onClick={async () => {
            await authClient.signOut();
            router.replace("/");
          }}
        >
          Sign out
        </button>
      </div>
      <div
        className="mb-8"
        aria-label={`Step ${Math.min(idx + 1, ONBOARDING_STEPS.length)} of ${ONBOARDING_STEPS.length}`}
      >
        <ol className="flex items-end gap-1" aria-hidden>
          {ONBOARDING_STEPS.map((s, i) => (
            <motion.li
              key={s}
              className={cn(
                "h-9 flex-1 origin-bottom rounded-t-[7px]",
                i <= idx ? PAPER_BG[PAPERS[i % PAPERS.length]!] : "bg-surface-3",
              )}
              initial={false}
              animate={{ scaleY: i === idx ? 1 : i < idx ? 0.62 : 0.34 }}
              transition={{ type: "spring", stiffness: 380, damping: 22 }}
            />
          ))}
        </ol>
        <div className="bg-ink h-[3px] rounded-full" aria-hidden />
        <p className="text-ink-2 mt-3 text-sm font-semibold">
          Page {Math.min(idx + 1, ONBOARDING_STEPS.length)} of {ONBOARDING_STEPS.length}
        </p>
      </div>
      {catalog.isLoading || own.isLoading ? (
        <LoadingList rows={3} />
      ) : catalog.error || own.error ? (
        <ErrorState
          error={catalog.error ?? own.error}
          onRetry={() => {
            catalog.refetch();
            own.refetch();
          }}
        />
      ) : (
        <AnimatePresence mode="wait" custom={dir}>
          <motion.section
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            // Exiting steps must not receive input (prevents double-submits during the transition).
            exit={{ opacity: 0, x: dir * -24, pointerEvents: "none" }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="pb-16"
          >
            <h1 className="display -mt-5 mb-7 text-[2.9rem] leading-[1]">{TITLES[step]}</h1>
            {step === "details" && (
              <S.Details own={own.data!} onDone={next} onDenied={() => setDenied(true)} />
            )}
            {step === "modes" && <S.Modes own={own.data!} onDone={next} back={back} />}
            {step === "photos" && <S.Photos onDone={next} back={back} />}
            {step === "verify" && <S.Verify onDone={next} back={back} />}
            {step === "prompts" && (
              <S.Prompts own={own.data!} catalog={catalog.data!} onDone={next} back={back} />
            )}
            {step === "interests" && (
              <S.Interests own={own.data!} catalog={catalog.data!} onDone={next} back={back} />
            )}
            {step === "lifestyle" && (
              <S.Lifestyle own={own.data!} catalog={catalog.data!} onDone={next} back={back} />
            )}
            {step === "preferences" && (
              <S.Preferences own={own.data!} catalog={catalog.data!} onDone={next} back={back} />
            )}
            {step === "privacy" && <S.Privacy own={own.data!} onDone={next} back={back} />}
            {step === "done" && <S.Finish goTo={go} />}
          </motion.section>
        </AnimatePresence>
      )}
    </main>
  );
}
