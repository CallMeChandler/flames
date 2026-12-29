"use client";
import { motion } from "motion/react";
import { Sticker } from "@/components/paper/sticker";
import type { Placed } from "./types";

/** A sticker landing: it comes down large, squashes on contact and settles. */
export function StuckSticker({
  s,
  size = 72,
  still,
}: {
  s: Placed;
  size?: number;
  still?: boolean;
}) {
  return (
    <span
      className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${s.x}%`, top: `${s.y}%` }}
    >
      <motion.span
        key={s.slug}
        className="block"
        initial={still ? false : { scale: 1.7, rotate: 14, opacity: 0.6 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 700, damping: 18, mass: 0.7 }}
      >
        <Sticker slug={s.slug} size={size} />
      </motion.span>
    </span>
  );
}
