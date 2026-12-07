"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo } from "react";

const PETALS = ["#FF416C", "#FF7255", "#FFB76B", "#A78BFA", "#FF416C", "#FFAD66"];

/**
 * A one-shot burst of six-point "petals" (the FLAMES mark, not fire). Re-fires whenever `fire`
 * changes to a new positive number. Decorative only; nothing renders with reduced motion.
 */
export function SparkBurst({
  fire,
  count = 18,
  spread = 120,
  className,
}: {
  fire: number;
  count?: number;
  spread?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const parts = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (fire % 7) * 0.3;
        const d = spread * (0.55 + ((i * 37 + fire * 13) % 45) / 100);
        return {
          x: Math.cos(a) * d,
          y: Math.sin(a) * d,
          rot: (i * 47 + fire * 31) % 360,
          size: 6 + ((i * 7 + fire) % 3) * 3,
          color: PETALS[i % PETALS.length]!,
          dot: i % 3 === 2,
        };
      }),
    [count, spread, fire],
  );
  if (reduce || fire <= 0) return null;
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 grid place-items-center ${className ?? ""}`}
    >
      <AnimatePresence>
        <span key={fire} className="relative block size-0">
          {parts.map((p, i) => (
            <motion.span
              key={i}
              className="absolute block"
              style={{
                width: p.dot ? p.size : p.size * 0.55,
                height: p.dot ? p.size : p.size * 1.9,
                borderRadius: 999,
                background: p.color,
                left: -p.size / 2,
                top: -p.size,
              }}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.4, rotate: p.rot }}
              animate={{
                x: p.x,
                y: p.y,
                opacity: 0,
                scale: 1,
                rotate: p.rot + 140,
              }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
            />
          ))}
          <motion.span
            className="absolute block rounded-full border-2 border-[#FF416C]"
            style={{ width: 20, height: 20, left: -10, top: -10 }}
            initial={{ scale: 0.2, opacity: 0.9 }}
            animate={{ scale: spread / 9, opacity: 0 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
          />
        </span>
      </AnimatePresence>
    </span>
  );
}
