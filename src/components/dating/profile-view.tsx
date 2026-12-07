"use client";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { DemoBadge, VerifiedBadge } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Aura, auraFor } from "@/components/motion/aura";
import { PhotoStory } from "./photo-story";
import { SparkButton } from "./spark-button";
import type { LikeTarget, ProfileCard } from "./types";

/**
 * Full profile. All photos live in one story-style hero (tap to page); prompts follow as
 * editorial cards that rise in as you scroll, then interests and spots. In Spark, the photo
 * you're looking at and every prompt can be liked (tap for a comment, hold to send instantly).
 * In Circle there are no romantic actions.
 */
export function ProfileView({
  p,
  onLike,
  onQuickLike,
  tone = "spark",
  menu,
  photoIndex,
  onPhotoIndex,
  hero = "card",
}: {
  p: ProfileCard;
  onLike?: (t: LikeTarget) => void;
  onQuickLike?: (t: LikeTarget) => void;
  tone?: "spark" | "circle";
  menu?: ReactNode;
  photoIndex?: number;
  onPhotoIndex?: (i: number) => void;
  /** "deck": the hero is rendered by the discover deck around this view. */
  hero?: "card" | "deck";
}) {
  const [own, setOwn] = useState(0);
  const idx = photoIndex ?? own;
  const setIdx = onPhotoIndex ?? setOwn;
  const photo = p.photos[Math.min(idx, p.photos.length - 1)];
  const facts = [
    p.pronouns,
    p.course && p.branch ? `${p.course} · ${p.branch}` : (p.course ?? p.branch),
    p.graduationYear ? `Class of ’${String(p.graduationYear).slice(2)}` : null,
  ].filter(Boolean) as string[];
  const photoTarget = photo ? ({ kind: "photo", id: photo.id, url: photo.url } as const) : null;

  return (
    <article aria-label={`${p.displayName}'s profile`} className="relative space-y-4">
      {menu ? <div className="flex justify-end">{menu}</div> : null}
      <div
        className={cn(
          "shadow-lift relative overflow-hidden rounded-[30px]",
          hero === "deck" && "rounded-[30px]",
        )}
      >
        <PhotoStory
          name={p.displayName}
          photos={p.photos}
          index={idx}
          onIndex={setIdx}
          priority
          className="aspect-[4/5] w-full"
          overlay={
            <>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[6] bg-gradient-to-t from-black/80 via-black/30 to-transparent p-5 pt-24 text-white">
                <NameTitle name={p.displayName} age={p.age} />
                {facts.length ? (
                  <p className="mt-2 text-sm text-white/85">{facts.join(" · ")}</p>
                ) : null}
              </div>
              <div className="absolute top-6 left-3 z-[6] flex gap-1.5">
                {p.photoVerified ? <VerifiedBadge /> : null}
                {p.isDemo ? <DemoBadge /> : null}
              </div>
              {onLike && photoTarget ? (
                <div className="absolute right-4 bottom-4 z-[7]">
                  <SparkButton
                    label={`Like ${p.displayName}'s photo ${idx + 1}`}
                    tone={tone}
                    onTap={() => onLike(photoTarget)}
                    onQuick={onQuickLike ? () => onQuickLike(photoTarget) : undefined}
                  />
                </div>
              ) : null}
            </>
          }
        />
      </div>

      <div className="relative">
        <Aura seed={p.userId} className="-inset-x-6 -top-10 bottom-0 opacity-40" intensity={0.35} />
        <div className="relative space-y-4">
          {p.prompts.map((pr, k) => (
            <PromptCard
              key={pr.id}
              k={k}
              seed={p.userId}
              question={pr.question}
              answer={pr.answer}
              action={
                onLike ? (
                  <SparkButton
                    label={`Like ${p.displayName}'s answer: ${pr.question}`}
                    tone={tone}
                    onTap={() =>
                      onLike({
                        kind: "prompt",
                        id: pr.id,
                        question: pr.question,
                        answer: pr.answer,
                      })
                    }
                    onQuick={
                      onQuickLike
                        ? () =>
                            onQuickLike({
                              kind: "prompt",
                              id: pr.id,
                              question: pr.question,
                              answer: pr.answer,
                            })
                        : undefined
                    }
                  />
                ) : null
              }
            />
          ))}
          {p.interests.length || p.hotspots.length || p.lifestyle.length ? (
            <Facts p={p} tone={tone} />
          ) : null}
        </div>
      </div>
    </article>
  );
}

/** Name rises in letter by letter; screen readers get the plain text. */
function NameTitle({ name, age }: { name: string; age: number }) {
  return (
    <h2
      aria-label={`${name}, ${age}`}
      className="display flex flex-wrap items-baseline text-[2.4rem] leading-none font-semibold"
    >
      <span aria-hidden className="inline-flex overflow-hidden pb-1">
        {[...name].map((ch, i) => (
          <motion.span
            key={`${name}-${i}`}
            className="inline-block"
            initial={{ y: "110%", rotate: 8 }}
            animate={{ y: 0, rotate: 0 }}
            transition={{ delay: 0.05 + i * 0.035, type: "spring", stiffness: 420, damping: 28 }}
          >
            {ch}
          </motion.span>
        ))}
      </span>
      <motion.span
        aria-hidden
        className="ml-2 font-normal text-white/90"
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.1 + name.length * 0.035 }}
      >
        {age}
      </motion.span>
    </h2>
  );
}

const VARIANTS = ["paper", "ink", "tint"] as const;

function PromptCard({
  k,
  seed,
  question,
  answer,
  action,
}: {
  k: number;
  seed: string;
  question: string;
  answer: string;
  action: ReactNode;
}) {
  const variant = VARIANTS[k % VARIANTS.length]!;
  const [a, b] = auraFor(seed);
  return (
    <motion.section
      initial={{ opacity: 0, y: 36, rotate: k % 2 ? 1.2 : -1.2 }}
      whileInView={{ opacity: 1, y: 0, rotate: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
      className={cn(
        "relative overflow-hidden rounded-[28px] p-6 pr-20",
        variant === "paper" && "bg-surface shadow-soft ring-line ring-1",
        variant === "ink" && "bg-ink text-bg shadow-lift",
        variant === "tint" && "shadow-soft ring-line ring-1",
      )}
      style={
        variant === "tint"
          ? {
              background: `linear-gradient(135deg, color-mix(in oklab, ${a} 18%, var(--surface)), color-mix(in oklab, ${b} 14%, var(--surface)))`,
            }
          : undefined
      }
    >
      <span
        aria-hidden
        className="display pointer-events-none absolute top-1 right-5 text-[6rem] leading-none opacity-15"
        style={{ color: variant === "ink" ? "var(--peach)" : a }}
      >
        “
      </span>
      <h3
        className={cn(
          "text-xs font-semibold tracking-[0.12em] uppercase",
          variant === "ink" ? "text-bg/70" : "text-ink-2",
        )}
      >
        {question}
      </h3>
      <p className="display mt-3 text-[1.7rem] leading-[1.15] font-medium">{answer}</p>
      {action ? <div className="absolute right-4 bottom-4">{action}</div> : null}
    </motion.section>
  );
}

function Facts({ p, tone }: { p: ProfileCard; tone: "spark" | "circle" }) {
  const items: { key: string; label: string; kind: "interest" | "spot" | "life" }[] = [
    ...p.interests.map((x) => ({ key: `i-${x.slug}`, label: x.label, kind: "interest" as const })),
    ...p.hotspots.map((h) => ({ key: `h-${h.id}`, label: h.name, kind: "spot" as const })),
    ...p.lifestyle.map((l) => ({
      key: `l-${l.category}`,
      label: `${l.label}: ${l.value}`,
      kind: "life" as const,
    })),
  ];
  return (
    <section
      aria-label="Interests and spots"
      className="bg-surface/80 ring-line rounded-[28px] p-5 ring-1 backdrop-blur"
    >
      <motion.ul
        className="flex flex-wrap gap-2"
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-30px" }}
        variants={{ show: { transition: { staggerChildren: 0.04 } } }}
      >
        {items.map((x) => (
          <motion.li
            key={x.key}
            variants={{
              hidden: { opacity: 0, scale: 0.6, y: 10 },
              show: {
                opacity: 1,
                scale: 1,
                y: 0,
                transition: { type: "spring", stiffness: 500, damping: 24 },
              },
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium",
              x.kind === "interest" &&
                (tone === "spark"
                  ? "text-coral-ink bg-[color-mix(in_oklab,var(--coral)_14%,transparent)]"
                  : "text-violet-ink bg-[color-mix(in_oklab,var(--violet)_18%,transparent)]"),
              x.kind === "spot" &&
                "text-amber-ink bg-[color-mix(in_oklab,var(--amber)_22%,transparent)]",
              x.kind === "life" && "bg-surface-2 text-ink-2",
            )}
          >
            {x.kind === "spot" ? <span aria-hidden>📍</span> : null}
            {x.label}
          </motion.li>
        ))}
      </motion.ul>
    </section>
  );
}
