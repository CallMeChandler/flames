"use client";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { Spinner } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { tabState } from "./hangout-card";

/**
 * The bottom of a notice. Pull the marked tab down until it rips (or press it) to join. If the
 * server says no, the tab goes back on.
 */
export function TearOff({
  capacity,
  accepted,
  paper,
  label,
  busy,
  onTear,
}: {
  capacity: number;
  accepted: number;
  paper: string;
  /** Null when there's nothing to tear: already in, full, or over. */
  label: string | null;
  busy: boolean;
  onTear: () => Promise<boolean>;
}) {
  const reduce = useReducedMotion();
  const { tabs, left } = tabState(capacity, accepted);
  const y = useMotionValue(0);
  // The tab hinges on its last fibres before it gives way.
  const rotate = useTransform(y, [0, 70, 320], [0, 7, 24]);
  const opacity = useTransform(y, [120, 320], [1, 0]);
  const [torn, setTorn] = useState(false);
  const firstFree = tabs - left;
  // A mouse drag ends with a click. Letting go early must not count as pressing the tab.
  const pulled = useRef(false);

  async function tear() {
    if (torn || busy) return;
    setTorn(true);
    if ("vibrate" in navigator) navigator.vibrate([10, 20, 10, 20, 24]);
    await animate(y, 320, reduce ? { duration: 0 } : { duration: 0.45, ease: [0.5, 0, 0.9, 0.5] });
    if (!(await onTear())) {
      setTorn(false);
      void animate(
        y,
        0,
        reduce ? { duration: 0 } : { type: "spring", stiffness: 300, damping: 26 },
      );
    }
  }

  return (
    <div className="on-paper relative flex h-28">
      {Array.from({ length: tabs }, (_, i) => {
        const gone = i < firstFree;
        const pull = label !== null && i === firstFree && left > 0;
        const edge = "border-t-2 border-dashed border-[rgb(20_26_60/0.35)]";
        if (pull)
          return (
            <div key={i} className={cn("relative flex-[2.6]", edge)}>
              <motion.button
                type="button"
                onClick={() => {
                  if (pulled.current) pulled.current = false;
                  else void tear();
                }}
                disabled={busy || torn}
                drag={torn ? false : "y"}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.6 }}
                onDragStart={() => (pulled.current = true)}
                onDragEnd={(_, i) => {
                  setTimeout(() => (pulled.current = false), 0);
                  if (i.offset.y > 70 || i.velocity.y > 500) void tear();
                }}
                style={{ y, rotate, opacity }}
                whileHover={{ scale: 1.03 }}
                className="bg-night shadow-lift relative z-10 flex size-full origin-top-left cursor-grab touch-none flex-col items-center justify-center rounded-b-[6px] px-1 text-center text-lg leading-tight font-semibold text-white active:cursor-grabbing"
              >
                {busy ? <Spinner /> : label}
              </motion.button>
            </div>
          );
        return (
          <span
            key={i}
            aria-hidden
            className={cn(
              "flex-1",
              edge,
              !gone && cn(paper, "border-l border-l-[rgb(20_26_60/0.25)] first:border-l-0"),
            )}
          />
        );
      })}
    </div>
  );
}
