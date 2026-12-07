"use client";
import { motion } from "motion/react";

const LETTERS = ["F", "L", "A", "M", "E", "S"];
const COLORS = ["#FF416C", "#FF7255", "#FFB76B", "#FF416C", "#FF7255", "#FFB76B"];

/**
 * Hero illustration: the six F·L·A·M·E·S slots grow out from a shared centre into the mark.
 * Rotation is a static SVG transform about the centre; only scale/opacity animate (from the
 * inner end of each slot), so the geometry is correct in every browser. Plays once. Reduced
 * motion is handled by the app-wide MotionConfig, so server and client render the same start.
 */
export function HeroMark() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[340px]" aria-hidden>
      <motion.svg
        viewBox="0 0 200 200"
        className="absolute inset-0 size-full"
        initial={{ rotate: -24 }}
        animate={{ rotate: 0 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      >
        {COLORS.map((c, i) => (
          <g key={i} transform={`rotate(${i * 60} 100 100)`}>
            <motion.g
              style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
              initial={{ scaleY: 0, opacity: 0 }}
              animate={{ scaleY: 1, opacity: 1 }}
              transition={{ delay: 0.15 + i * 0.08, type: "spring", stiffness: 160, damping: 18 }}
            >
              <rect x="88" y="14" width="24" height="76" rx="12" fill={c} />
              <text
                x="100"
                y="40"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                fill="#151116"
                fontFamily="var(--font-geist-sans)"
                transform={`rotate(${-i * 60} 100 35)`}
              >
                {LETTERS[i]}
              </text>
            </motion.g>
          </g>
        ))}
        <motion.circle
          cx="100"
          cy="100"
          r="13"
          fill="var(--ink)"
          style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.75, type: "spring", stiffness: 300, damping: 20 }}
        />
      </motion.svg>
    </div>
  );
}
