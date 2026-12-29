"use client";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

export type PageHandle = {
  /** 0 = lying flat, 1 = turned all the way over. */
  turn: MotionValue<number>;
  finish: (velocity?: number) => Promise<void>;
  settle: () => void;
};

const ANGLE = -172;

/**
 * One sheet in the book. It rotates about its left edge and shows its ruled back once it passes
 * vertical. The sheet underneath is already mounted, so nothing loads or flashes in when this
 * one is gone. Transform and opacity only.
 */
export function BookPage({
  current,
  arriving,
  onHandle,
  children,
}: {
  current: boolean;
  /** Turning back to this sheet: it starts turned over and comes down flat. */
  arriving?: boolean;
  onHandle: (h: PageHandle) => void;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const turn = useMotionValue(arriving ? 1 : 0);
  const rotateY = useTransform(turn, [0, 1], [0, ANGLE]);
  const shade = useTransform(turn, [0, 0.5, 1], [0, 0.35, 0.1]);
  const frontVisible = useTransform(turn, (t) => (t * -ANGLE < 90 ? 1 : 0));
  const backVisible = useTransform(turn, (t) => (t * -ANGLE < 90 ? 0 : 1));
  const cast = useTransform(turn, [0, 0.15, 1], [0, 0.4, 0]);
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!current) return;
    // Turn around the part of the sheet that's on screen, not the middle of a very tall page.
    const origin = () => {
      const r = box.current?.getBoundingClientRect();
      if (box.current && r)
        box.current.style.perspectiveOrigin = `50% ${window.innerHeight * 0.45 - r.top}px`;
    };
    const unsub = turn.on("change", (v) => v > 0 && v < 0.05 && origin());
    onHandle({
      turn,
      finish: async (velocity = 0) => {
        origin();
        await animate(
          turn,
          1,
          reduce
            ? { duration: 0 }
            : { type: "spring", stiffness: 120, damping: 24, velocity, restDelta: 0.01 },
        );
      },
      settle: () => void animate(turn, 0, { type: "spring", stiffness: 260, damping: 26 }),
    });
    return unsub;
  }, [current, onHandle, reduce, turn]);

  useLayoutEffect(() => {
    if (!arriving) return;
    const c = animate(
      turn,
      0,
      reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 22 },
    );
    return () => c.stop();
    // Only on mount: this describes how the sheet arrived.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={box}
      inert={!current}
      aria-hidden={!current || undefined}
      className={cn(
        "[perspective:1500px]",
        current
          ? "relative z-10"
          : "absolute inset-x-0 top-0 z-0 h-[max(100%,100dvh)] overflow-clip",
      )}
    >
      {current ? (
        <motion.div
          aria-hidden
          style={{ opacity: cast }}
          className="bg-night rounded-paper pointer-events-none absolute inset-0"
        />
      ) : null}
      <motion.div
        className="relative origin-left [will-change:transform] [transform-style:preserve-3d]"
        style={{ rotateY }}
      >
        <motion.div
          style={{ opacity: frontVisible }}
          className="shadow-lift rounded-paper relative"
        >
          {children}
          <motion.div
            aria-hidden
            style={{ opacity: shade }}
            className="bg-night rounded-paper pointer-events-none absolute inset-0"
          />
        </motion.div>
        <motion.div
          aria-hidden
          style={{ opacity: backVisible }}
          className="on-paper bg-surface ruled rounded-paper pointer-events-none absolute inset-0"
        />
      </motion.div>
    </div>
  );
}
