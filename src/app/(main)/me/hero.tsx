"use client";
import {
  BookOpenText,
  Camera,
  CaretRight,
  Moon,
  PencilSimple,
  Quotes,
  SlidersHorizontal,
  type Icon,
} from "@phosphor-icons/react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect } from "react";
import { cn } from "@/components/ui/cn";
import { PAPER_BG, paperFor } from "@/components/paper/paper";
import { Tape } from "@/components/paper/tape";
import type { ProfileCard } from "@/components/dating/types";

/** How complete the profile is, from things others actually see. */
function strength(c: ProfileCard) {
  const parts = [
    Math.min(c.photos.length / 6, 1) * 35,
    Math.min(c.prompts.length / 3, 1) * 30,
    Math.min(c.interests.length / 5, 1) * 20,
    c.hotspots.length ? 10 : 0,
    c.course || c.branch ? 5 : 0,
  ];
  return Math.round(parts.reduce((a, b) => a + b, 0));
}

/** The one thing that would help most, so the score comes with something to do about it. */
function nextStep(c: ProfileCard): { text: string; href: string } | null {
  if (c.photos.length < 6)
    return {
      text: `Add ${6 - c.photos.length} more photo${c.photos.length === 5 ? "" : "s"}`,
      href: "/settings/photos",
    };
  if (c.interests.length < 5)
    return { text: "Pick a few more interests", href: "/settings/interests" };
  if (!c.hotspots.length) return { text: "Add your campus spots", href: "/settings/interests" };
  if (!c.course && !c.branch) return { text: "Add your course", href: "/settings/profile" };
  return null;
}

/** The cover of your page: your photo, your name, and how filled in it is, drawn in pen. */
export function MeHero({ card }: { card: ProfileCard }) {
  const reduce = useReducedMotion();
  const score = strength(card);
  const step = nextStep(card);
  const p = useMotionValue(0);
  const scaleX = useTransform(p, [0, 100], [0, 1]);
  useEffect(() => {
    const c = animate(p, score, {
      duration: reduce ? 0 : 1.1,
      ease: [0.22, 1, 0.36, 1],
      delay: reduce ? 0 : 0.25,
    });
    return () => c.stop();
  }, [p, score, reduce]);
  return (
    <section
      aria-label="Your profile"
      className={cn(
        "on-paper shadow-lift rounded-paper relative mx-4 p-5",
        PAPER_BG[paperFor(card.userId)],
      )}
    >
      <div className="flex items-center gap-5">
        <motion.div
          className="relative shrink-0"
          initial={{ rotate: -16, y: -14 }}
          animate={{ rotate: -5, y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 13 }}
        >
          <div className="shadow-lift h-36 w-[116px] rounded-[4px] bg-white p-1.5 pb-6">
            {card.photos[0] ? (
              <img
                src={card.photos[0].url}
                alt=""
                className="size-full rounded-[2px] object-cover"
              />
            ) : null}
          </div>
          <Tape className="-top-3 left-1/2 -translate-x-1/2 rotate-3" />
        </motion.div>
        <div className="min-w-0 flex-1">
          <h2 className="display text-[2.4rem] leading-[0.95] break-words">
            {card.displayName}, {card.age}
          </h2>
          <p className="mt-3 text-[15px] font-semibold">
            Page <Counter to={score} />% filled in
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/60" aria-hidden>
            <motion.div style={{ scaleX }} className="bg-pen size-full origin-left rounded-full" />
          </div>
        </div>
      </div>
      {step ? (
        <Link
          href={step.href}
          className="bg-night mt-5 flex min-h-12 items-center justify-between rounded-full pr-4 pl-5 font-semibold text-white transition-transform active:scale-[0.98]"
        >
          {step.text}
          <CaretRight size={18} weight="bold" aria-hidden />
        </Link>
      ) : null}
    </section>
  );
}

function Counter({ to }: { to: number }) {
  const reduce = useReducedMotion();
  const v = useMotionValue(0);
  const text = useTransform(v, (x) => String(Math.round(x)));
  useEffect(() => {
    const c = animate(v, to, {
      duration: reduce ? 0 : 1,
      ease: "easeOut",
      delay: reduce ? 0 : 0.2,
    });
    return () => c.stop();
  }, [v, to, reduce]);
  return <motion.span>{text}</motion.span>;
}

const SECTIONS: { href: string; label: string; icon: Icon }[] = [
  { href: "/settings/photos", label: "Photos and verification", icon: Camera },
  { href: "/settings/prompts", label: "Answers", icon: Quotes },
  { href: "/settings/profile", label: "Name, course and basics", icon: PencilSimple },
  { href: "/settings/interests", label: "Interests and spots", icon: BookOpenText },
  { href: "/settings/lifestyle", label: "Lifestyle", icon: Moon },
  { href: "/settings/preferences", label: "Who you want to meet", icon: SlidersHorizontal },
];

export function EditLinks() {
  return (
    <nav aria-label="Edit profile" className="bg-surface shadow-soft rounded-paper overflow-hidden">
      {SECTIONS.map(({ href, label, icon: I }) => (
        <Link
          key={href}
          href={href}
          className="group border-line hover:bg-surface-2 flex min-h-14 items-center gap-4 border-b px-5 font-medium last:border-0"
        >
          <I
            size={24}
            className="text-pen transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-12"
            aria-hidden
          />
          <span className="flex-1">{label}</span>
          <CaretRight size={16} weight="bold" className="text-ink-3" aria-hidden />
        </Link>
      ))}
    </nav>
  );
}
