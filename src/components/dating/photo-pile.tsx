"use client";
import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Tape } from "@/components/paper/tape";
import { tiltFor } from "@/components/paper/paper";

/**
 * Printed photos in a loose pile, held by tape. Tap the right or left side (or use the arrow
 * keys) and the top print slides out and tucks in behind the others.
 */
export function PhotoPile({
  name,
  photos,
  index,
  onIndex,
  over,
  children,
}: {
  name: string;
  photos: { id: string; url: string }[];
  index: number;
  onIndex: (i: number) => void;
  /** A sticker is being held over the photo. */
  over?: boolean;
  /** Placed on top of the front print (a stuck sticker). */
  children?: ReactNode;
}) {
  const n = photos.length;
  const i = Math.min(index, Math.max(0, n - 1));
  // The print that was just moved off the top, so only that one arcs out to the side.
  const [leaving, setLeaving] = useState<string | null>(null);
  const go = (d: number) => {
    setLeaving(d > 0 ? (photos[i]?.id ?? null) : null);
    onIndex((i + d + n) % n);
  };
  return (
    <div
      className="relative aspect-[4/5] w-full"
      role="group"
      aria-roledescription="photo pile"
      aria-label={`${name}'s photos`}
      onKeyDown={(e) => {
        if (n < 2) return;
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      {photos.map((p, k) => {
        const depth = (k - i + n) % n; // 0 = on top
        const front = depth === 0;
        const back = depth === n - 1 && n > 1 && leaving === p.id;
        const hidden = depth > 2 && !back;
        return (
          <motion.div
            key={p.id}
            aria-hidden={!front}
            initial={false}
            animate={{
              x: back ? ["0%", "46%", "0%"] : "0%",
              rotate: front ? tiltFor(p.id, 1.2) : (depth % 2 ? 1 : -1) * (2.2 + depth * 0.8),
              scale: front ? 1 : 1 - Math.min(depth, 2) * 0.015,
              opacity: hidden ? 0 : 1,
              zIndex: n - depth,
            }}
            transition={{
              type: "spring",
              stiffness: 300,
              damping: 27,
              x: { duration: 0.42, times: [0, 0.45, 1], ease: "easeInOut" },
              zIndex: { duration: 0, delay: back ? 0.19 : 0 },
            }}
            className="shadow-lift absolute inset-0 rounded-[6px] bg-white p-2.5 pb-14"
          >
            <img
              src={p.url}
              alt={front ? `${name}, photo ${i + 1} of ${n}` : ""}
              className="size-full rounded-[2px] bg-[#dce2f6] object-cover"
              draggable={false}
              loading={depth < 2 ? "eager" : "lazy"}
            />
            <span aria-hidden className="hand absolute right-4 bottom-6 text-lg text-[#424973]">
              {k + 1} of {n}
            </span>
          </motion.div>
        );
      })}
      <Tape className="-top-3 left-[12%] -rotate-[9deg]" />
      <Tape className="-top-3 right-[26%] rotate-[7deg]" />
      <motion.div
        aria-hidden
        className="border-pen pointer-events-none absolute inset-1 z-[9] rounded-[8px] border-4 border-dashed"
        initial={false}
        animate={{ opacity: over ? 1 : 0, scale: over ? 1 : 0.97 }}
        transition={{ duration: 0.12 }}
      />
      <div className="pointer-events-none absolute inset-0 z-10">{children}</div>
      {n > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            onClick={() => go(-1)}
            className="absolute inset-y-0 left-0 z-[7] w-2/5 cursor-pointer"
          />
          <button
            type="button"
            aria-label="Next photo"
            onClick={() => go(1)}
            className="absolute inset-y-0 right-0 z-[7] w-3/5 cursor-pointer"
          />
        </>
      ) : null}
    </div>
  );
}
