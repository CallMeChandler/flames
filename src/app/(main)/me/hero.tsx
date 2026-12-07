"use client";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect } from "react";
import { Aura, auraFor } from "@/components/motion/aura";
import { VerifiedBadge } from "@/components/ui/chip";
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

export function MeHero({ card }: { card: ProfileCard }) {
  const reduce = useReducedMotion();
  const score = strength(card);
  const [a, b] = auraFor(card.userId);
  const p = useMotionValue(0);
  const ring = useTransform(p, (v) => `${v * 3.6}deg`);
  useEffect(() => {
    const c = animate(p, score, {
      duration: reduce ? 0 : 1.2,
      ease: [0.22, 1, 0.36, 1],
      delay: reduce ? 0 : 0.2,
    });
    return () => c.stop();
  }, [p, score, reduce]);
  return (
    <section
      aria-label="Your profile"
      className="bg-ink text-bg shadow-lift relative mx-5 overflow-hidden rounded-[30px] p-5"
    >
      <Aura seed={card.userId} intensity={0.5} />
      <div className="relative flex items-center gap-5">
        <motion.div
          className="relative grid size-28 shrink-0 place-items-center rounded-full"
          style={{
            background: `conic-gradient(${a} 0deg, ${b} var(--r), rgb(255 255 255 / 0.12) var(--r))`,
            ["--r" as string]: ring,
          }}
          initial={{ scale: 0.8, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 18 }}
        >
          <div className="bg-ink size-[100px] overflow-hidden rounded-full p-1">
            {card.photos[0] ? (
              <img
                src={card.photos[0].url}
                alt=""
                className="size-full rounded-full object-cover"
              />
            ) : null}
          </div>
        </motion.div>
        <div className="min-w-0">
          <h2 className="display truncate text-3xl font-semibold">
            {card.displayName}, <span className="font-normal">{card.age}</span>
          </h2>
          <div className="mt-2">{card.photoVerified ? <VerifiedBadge /> : null}</div>
          <p className="text-bg/75 mt-2 text-sm">
            Profile strength <Counter to={score} />%
          </p>
        </div>
      </div>
      <ul className="relative mt-5 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["Photos", card.photos.length, "/settings/photos"],
            ["Prompts", card.prompts.length, "/settings/prompts"],
            ["Interests", card.interests.length, "/settings/interests"],
          ] as const
        ).map(([label, n, href], i) => (
          <motion.li
            key={label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 + i * 0.07 }}
          >
            <Link
              href={href}
              className="block rounded-2xl bg-white/10 py-3 transition hover:bg-white/15"
            >
              <span className="display block text-2xl font-semibold tabular-nums">
                <Counter to={n} />
              </span>
              <span className="text-bg/70 block text-xs">{label}</span>
            </Link>
          </motion.li>
        ))}
      </ul>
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

export function EditTiles({ links }: { links: readonly (readonly [string, string, string])[] }) {
  const reduce = useReducedMotion();
  return (
    <motion.nav
      aria-label="Edit profile"
      className="grid grid-cols-2 gap-2"
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.04, delayChildren: 0.15 } } }}
    >
      {links.map(([href, label, icon]) => (
        <motion.div
          key={href}
          variants={{
            hidden: { opacity: 0, y: 10, scale: 0.97 },
            show: { opacity: 1, y: 0, scale: 1 },
          }}
          whileHover={reduce ? undefined : { y: -2 }}
          whileTap={{ scale: 0.97 }}
        >
          <Link
            href={href}
            className="bg-surface ring-line hover:bg-surface-2 flex min-h-14 items-center gap-3 rounded-2xl px-4 text-[15px] font-medium ring-1"
          >
            <span aria-hidden className="text-lg">
              {icon}
            </span>
            {label}
          </Link>
        </motion.div>
      ))}
    </motion.nav>
  );
}
