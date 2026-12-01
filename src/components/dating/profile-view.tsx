"use client";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Chip, DemoBadge, VerifiedBadge } from "@/components/ui/chip";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { LikeTarget, ProfileCard } from "./types";

/**
 * Full profile, interleaving photos and prompts. In Spark each photo/prompt has its own like
 * button (likes target something specific). In Circle there are no romantic actions.
 */
export function ProfileView({
  p,
  onLike,
  tone = "spark",
  menu,
}: {
  p: ProfileCard;
  onLike?: (t: LikeTarget) => void;
  tone?: "spark" | "circle";
  menu?: ReactNode;
}) {
  const blocks: ReactNode[] = [];
  const max = Math.max(p.photos.length, p.prompts.length);
  for (let i = 0; i < max; i++) {
    const ph = p.photos[i];
    const pr = p.prompts[i];
    if (ph)
      blocks.push(
        <figure
          key={`ph-${ph.id}`}
          className="bg-surface-2 relative overflow-hidden rounded-[26px]"
        >
          {}
          <img
            src={ph.url}
            alt={`${p.displayName}, photo ${i + 1}`}
            className="aspect-[4/5] w-full object-cover"
            loading={i === 0 ? "eager" : "lazy"}
          />
          {i === 0 ? (
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-5 pt-16 text-white">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="display text-[2.1rem] leading-none font-semibold">
                    {p.displayName}, <span className="font-normal">{p.age}</span>
                  </h2>
                  <p className="mt-1.5 text-sm text-white/85">
                    {[
                      p.pronouns,
                      p.course && p.branch ? `${p.course} · ${p.branch}` : (p.course ?? p.branch),
                      p.graduationYear ? `’${String(p.graduationYear).slice(2)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </div>
            </figcaption>
          ) : null}
          <div className="absolute top-3 left-3 flex gap-1.5">
            {i === 0 && p.photoVerified ? <VerifiedBadge /> : null}
            {i === 0 && p.isDemo ? <DemoBadge /> : null}
          </div>
          {onLike ? (
            <LikeButton
              label={`Like ${p.displayName}'s photo ${i + 1}`}
              onClick={() => onLike({ kind: "photo", id: ph.id, url: ph.url })}
              tone={tone}
            />
          ) : null}
        </figure>,
      );
    if (pr)
      blocks.push(
        <section
          key={`pr-${pr.id}`}
          className="bg-surface shadow-soft ring-line relative rounded-[26px] p-6 pr-16 ring-1"
        >
          <h3 className="text-ink-2 text-sm font-semibold">{pr.question}</h3>
          <p className="display mt-2 text-[1.6rem] leading-snug font-medium">{pr.answer}</p>
          {onLike ? (
            <LikeButton
              label={`Like ${p.displayName}'s answer: ${pr.question}`}
              onClick={() =>
                onLike({ kind: "prompt", id: pr.id, question: pr.question, answer: pr.answer })
              }
              tone={tone}
              inline
            />
          ) : null}
        </section>,
      );
    if (i === 0 && (p.interests.length || p.hotspots.length || p.lifestyle.length))
      blocks.push(
        <section key="facts" className="bg-surface ring-line rounded-[26px] p-5 ring-1">
          <div className="flex flex-wrap gap-2">
            {p.interests.map((x) => (
              <Chip key={x.slug} tone={tone}>
                {x.label}
              </Chip>
            ))}
            {p.hotspots.map((h) => (
              <Chip key={h.id} tone="hangout">
                📍 {h.name}
              </Chip>
            ))}
            {p.lifestyle.map((l) => (
              <Chip key={l.category}>
                {l.label}: {l.value}
              </Chip>
            ))}
          </div>
        </section>,
      );
  }
  return (
    <article aria-label={`${p.displayName}'s profile`} className="space-y-3">
      {menu ? <div className="flex justify-end">{menu}</div> : null}
      {blocks}
    </article>
  );
}

function LikeButton({
  label,
  onClick,
  inline,
  tone,
}: {
  label: string;
  onClick: () => void;
  inline?: boolean;
  tone: "spark" | "circle";
}) {
  return (
    <motion.div
      whileTap={{ scale: 0.85 }}
      className={cn("absolute", inline ? "right-4 bottom-4" : "right-4 bottom-4")}
    >
      <IconButton label={label} tone="raised" onClick={onClick} className="bg-surface size-12">
        <svg
          viewBox="0 0 24 24"
          className={cn("size-6", tone === "spark" ? "text-coral-ink" : "text-violet-ink")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path
            d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z"
            strokeLinejoin="round"
          />
        </svg>
      </IconButton>
    </motion.div>
  );
}
