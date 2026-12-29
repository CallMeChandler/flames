"use client";
import { MapPin, Sticker as StickerIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { DemoBadge, VerifiedBadge } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { PAPER_BG, paperFor, tiltFor } from "@/components/paper/paper";
import { PhotoPile } from "./photo-pile";
import { StuckSticker } from "./stuck-sticker";
import { targetKey, type LikeTarget, type Placed, type ProfileCard } from "./types";

/**
 * One person's page in the slam book, on their own colour of chart paper: taped photos, their
 * name painted big, then the questions with handwritten answers. In Spark each photo and answer
 * is a place a sticker can go (`data-drop`). Circle pages have no romantic actions at all.
 */
export function ProfileView({
  p,
  onStick,
  placed,
  over,
  menu,
  photoIndex,
  onPhotoIndex,
  className,
}: {
  p: ProfileCard;
  /** Present when stickers can be used on this page. */
  onStick?: (t: LikeTarget) => void;
  placed?: { target: string; sticker: Placed } | null;
  /** Target key a held sticker is currently above. */
  over?: string | null;
  menu?: ReactNode;
  photoIndex?: number;
  onPhotoIndex?: (i: number) => void;
  className?: string;
}) {
  const [own, setOwn] = useState(0);
  const idx = Math.min(photoIndex ?? own, Math.max(0, p.photos.length - 1));
  const setIdx = onPhotoIndex ?? setOwn;
  const photo = p.photos[idx];
  const photoKey = photo ? targetKey({ kind: "photo", id: photo.id }) : null;
  const facts = [
    p.pronouns,
    p.course && p.branch ? `${p.course} ${p.branch}` : (p.course ?? p.branch),
    p.graduationYear ? `class of ’${String(p.graduationYear).slice(2)}` : null,
  ].filter(Boolean) as string[];

  return (
    <article
      aria-label={`${p.displayName}'s page`}
      className={cn(
        "on-paper rounded-paper relative px-5 pt-7 pb-8",
        PAPER_BG[paperFor(p.userId)],
        className,
      )}
    >
      {menu ? <div className="absolute top-3 right-3 z-20">{menu}</div> : null}
      <div
        className="relative mx-auto max-w-[clamp(250px,(100dvh-420px)*0.8,420px)]"
        data-drop={onStick ? photoKey : undefined}
      >
        <PhotoPile
          name={p.displayName}
          photos={p.photos}
          index={idx}
          onIndex={setIdx}
          over={!!photoKey && over === photoKey}
        >
          {placed && placed.target === photoKey ? <StuckSticker s={placed.sticker} /> : null}
        </PhotoPile>
        {onStick && photo ? (
          <StickButton
            label={`Put a sticker on ${p.displayName}'s photo ${idx + 1}`}
            onClick={() => onStick({ kind: "photo", id: photo.id })}
            className="absolute right-4 bottom-[68px] z-[12]"
          />
        ) : null}
      </div>

      <header className="@container relative z-[11] -mt-6">
        <h2
          className="display name-cutout leading-[0.95] break-words"
          data-text={`${p.displayName}, ${p.age}`}
          style={{
            // As big as fits on one line; only very long names wrap.
            fontSize: `clamp(2.3rem, ${(100 / (0.64 * `${p.displayName}, ${p.age}`.length)).toFixed(1)}cqw, 4.4rem)`,
          }}
        >
          {p.displayName}, {p.age}
        </h2>
        {facts.length ? <p className="hand mt-2 text-xl leading-snug">{facts.join(", ")}</p> : null}
        {p.photoVerified || p.isDemo ? (
          <div className="mt-3 flex gap-2">
            {p.photoVerified ? <VerifiedBadge /> : null}
            {p.isDemo ? <DemoBadge /> : null}
          </div>
        ) : null}
      </header>

      <div className="mt-8 space-y-7">
        {p.prompts.map((pr) => {
          const key = targetKey({ kind: "prompt", id: pr.id });
          return (
            <Answer
              key={pr.id}
              question={pr.question}
              answer={pr.answer}
              tilt={tiltFor(pr.id, 1.1)}
              over={over === key}
              drop={onStick ? key : undefined}
              action={
                onStick ? (
                  <StickButton
                    label={`Put a sticker on ${p.displayName}'s answer: ${pr.question}`}
                    onClick={() => onStick({ kind: "prompt", id: pr.id })}
                  />
                ) : null
              }
            >
              {placed?.target === key ? <StuckSticker s={placed.sticker} size={64} /> : null}
            </Answer>
          );
        })}
      </div>

      <Likes p={p} />
    </article>
  );
}

/** Tap to put a sticker here without dragging one. */
function StickButton({
  label,
  onClick,
  className,
}: {
  label: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title="Put a sticker here"
      onClick={onClick}
      className={cn(
        "bg-night grid size-12 shrink-0 place-items-center rounded-full text-white transition-transform duration-150 active:scale-90 active:-rotate-12",
        className,
      )}
    >
      <StickerIcon size={24} weight="fill" aria-hidden />
    </button>
  );
}

function Answer({
  question,
  answer,
  tilt,
  over,
  drop,
  action,
  children,
}: {
  question: string;
  answer: string;
  tilt: number;
  over: boolean;
  drop?: string;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      data-drop={drop}
      className="shadow-soft relative rounded-[6px] bg-white p-5 pb-4"
      style={{ rotate: `${tilt}deg` }}
    >
      <h3 className="text-ink-2 text-[15px] font-semibold">{question}</h3>
      <div className="mt-1.5 flex items-end gap-3">
        <Handwriting text={answer} />
        {action}
      </div>
      <motion.span
        aria-hidden
        className="border-pen pointer-events-none absolute inset-1 rounded-[4px] border-[3px] border-dashed"
        initial={false}
        animate={{ opacity: over ? 1 : 0 }}
        transition={{ duration: 0.12 }}
      />
      {children}
    </section>
  );
}

/** Words appear in writing order the first time an answer comes into view. */
function Handwriting({ text }: { text: string }) {
  return (
    <motion.p
      className="hand text-pen min-w-0 flex-1 text-[1.6rem] leading-[1.25] font-bold break-words"
      initial="blank"
      whileInView="written"
      viewport={{ once: true, amount: 0.4 }}
      variants={{ written: { transition: { staggerChildren: 0.045 } } }}
    >
      {text.split(/(\s+)/).map((w, i) =>
        /^\s+$/.test(w) ? (
          " "
        ) : (
          <motion.span
            key={i}
            className="inline-block max-w-full"
            variants={{
              blank: { opacity: 0, x: -5 },
              written: { opacity: 1, x: 0, transition: { duration: 0.16 } },
            }}
          >
            {w}
          </motion.span>
        ),
      )}
    </motion.p>
  );
}

function Likes({ p }: { p: ProfileCard }) {
  if (!p.interests.length && !p.hotspots.length && !p.lifestyle.length) return null;
  return (
    <section aria-label="Interests and places" className="mt-9">
      <ul className="flex flex-wrap gap-2.5">
        {p.interests.map((x) => (
          <li
            key={x.slug}
            className="bg-night rounded-full px-4 py-1.5 text-[15px] font-semibold text-white"
            style={{ rotate: `${tiltFor(x.slug, 3)}deg` }}
          >
            {x.label}
          </li>
        ))}
      </ul>
      {p.hotspots.length ? (
        <p className="mt-5 flex items-start gap-2 text-[15px] font-medium">
          <MapPin size={22} weight="fill" className="shrink-0" aria-hidden />
          <span>Usually around {listOf(p.hotspots.map((h) => h.name))}</span>
        </p>
      ) : null}
      {p.lifestyle.length ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[15px]">
          {p.lifestyle.map((l) => (
            <div key={l.category}>
              <dt className="text-ink-2 text-sm">{l.label}</dt>
              <dd className="font-semibold">{l.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

const listOf = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
