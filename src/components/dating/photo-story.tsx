"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Story-style photo pager: tap the right/left side (or use the arrow buttons / keys) to move
 * between photos. Segments at the top show position. Controlled, so a parent can like "the photo
 * you're looking at".
 */
export function PhotoStory({
  name,
  photos,
  index,
  onIndex,
  overlay,
  className,
  priority,
}: {
  name: string;
  photos: { id: string; url: string }[];
  index: number;
  onIndex: (i: number) => void;
  overlay?: ReactNode;
  className?: string;
  priority?: boolean;
}) {
  const reduce = useReducedMotion();
  const n = photos.length;
  const i = Math.min(index, Math.max(0, n - 1));
  const go = (d: number) => onIndex(Math.max(0, Math.min(n - 1, i + d)));
  const current = photos[i];
  return (
    <div
      className={cn("bg-surface-2 relative overflow-hidden", className)}
      role="group"
      aria-roledescription="photo gallery"
      aria-label={`${name}'s photos`}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {current ? (
          <motion.div
            key={current.id}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.01 : 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <img
              src={current.url}
              alt={`${name}, photo ${i + 1} of ${n}`}
              className="kenburns size-full object-cover"
              draggable={false}
              loading={priority && i === 0 ? "eager" : "lazy"}
            />
          </motion.div>
        ) : null}
      </AnimatePresence>
      {/* Preload the next photo so paging feels instant. */}
      {photos[i + 1] ? <link rel="preload" as="image" href={photos[i + 1]!.url} /> : null}

      {n > 1 ? (
        <div className="absolute inset-x-3 top-3 z-10 flex gap-1.5" aria-hidden>
          {photos.map((p, k) => (
            <span key={p.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
              <span
                className="block h-full origin-left rounded-full bg-white"
                style={
                  k < i
                    ? { transform: "scaleX(1)" }
                    : k === i
                      ? { animation: "story-fill .45s ease-out both" }
                      : { transform: "scaleX(0)" }
                }
              />
            </span>
          ))}
        </div>
      ) : null}

      {n > 1 ? (
        <>
          <button
            type="button"
            aria-label="Previous photo"
            disabled={i === 0}
            onClick={() => go(-1)}
            className="absolute inset-y-0 left-0 z-[5] w-1/3 cursor-w-resize disabled:cursor-default"
          />
          <button
            type="button"
            aria-label="Next photo"
            disabled={i === n - 1}
            onClick={() => go(1)}
            className="absolute inset-y-0 right-0 z-[5] w-1/3 cursor-e-resize disabled:cursor-default"
          />
        </>
      ) : null}
      {overlay}
    </div>
  );
}
