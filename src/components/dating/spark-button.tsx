"use client";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useId, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { SparkBurst } from "@/components/motion/burst";

const HOLD_MS = 650;
const PETAL_COLORS = ["#FF416C", "#FF7255", "#FFB76B", "#FF416C", "#FF7255", "#FFB76B"];

/**
 * The signature like control. Tap (or Enter/Space) opens the composer. Press and hold fills the
 * six petals of the FLAMES mark one by one; when the last fills, the like is sent instantly with
 * a burst. Holding is an enhancement: every action is reachable by tap and keyboard.
 */
export function SparkButton({
  label,
  onTap,
  onQuick,
  size = "md",
  tone = "spark",
  className,
}: {
  label: string;
  onTap: () => void;
  onQuick?: () => void;
  size?: "md" | "lg";
  tone?: "spark" | "circle";
  className?: string;
}) {
  const reduce = useReducedMotion();
  const hint = useId();
  const progress = useMotionValue(0);
  const ring = useTransform(progress, (p) => `${p * 100}%`);
  const anim = useRef<ReturnType<typeof animate> | null>(null);
  const fired = useRef(false);
  const [burst, setBurst] = useState(0);
  const px = size === "lg" ? 72 : 52;

  function start(e: React.PointerEvent) {
    if (e.button !== 0) return;
    fired.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    if (!onQuick) return;
    anim.current?.stop();
    anim.current = animate(progress, 1, {
      duration: (HOLD_MS * (1 - progress.get())) / 1000,
      ease: "linear",
      onComplete: () => {
        fired.current = true;
        setBurst((n) => n + 1);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(14);
        onQuick();
        animate(progress, 0, { duration: 0.35, delay: 0.25 });
      },
    });
  }
  function end(cancelled: boolean) {
    anim.current?.stop();
    if (!fired.current) {
      animate(progress, 0, { duration: 0.18 });
      if (!cancelled) onTap();
    }
    fired.current = true; // swallow the click that follows pointerup
  }

  return (
    <motion.button
      type="button"
      aria-label={label}
      aria-describedby={onQuick ? hint : undefined}
      whileTap={reduce ? undefined : { scale: 0.9 }}
      whileHover={reduce ? undefined : { scale: 1.05 }}
      transition={{ type: "spring", stiffness: 500, damping: 26 }}
      onPointerDown={start}
      onPointerUp={() => end(false)}
      onPointerCancel={() => end(true)}
      onPointerLeave={(e) => {
        if (e.buttons) end(true);
      }}
      onClick={(e) => {
        // Keyboard activation (no pointer sequence) opens the composer.
        if (e.detail === 0) onTap();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        "relative isolate grid shrink-0 touch-none place-items-center rounded-full select-none",
        "bg-surface shadow-lift ring-line ring-1",
        className,
      )}
      style={{ width: px, height: px, WebkitTouchCallout: "none" }}
    >
      {/* hold progress ring */}
      <motion.span
        aria-hidden
        className="absolute inset-0 rounded-full"
        style={{
          background: `conic-gradient(${tone === "spark" ? "var(--coral)" : "var(--violet)"} var(--p), transparent 0)`,
          ["--p" as string]: ring,
          mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
          WebkitMask:
            "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 3px))",
        }}
      />
      <svg viewBox="0 0 64 64" className={size === "lg" ? "size-10" : "size-7"} aria-hidden>
        {PETAL_COLORS.map((c, i) => (
          <Petal key={i} i={i} color={tone === "spark" ? c : "#A78BFA"} progress={progress} />
        ))}
        <circle cx="32" cy="32" r="5" className="fill-ink" />
      </svg>
      {onQuick ? (
        <span id={hint} className="sr-only">
          Opens a like with an optional comment.
        </span>
      ) : null}
      <SparkBurst fire={burst} spread={px * 1.6} />
    </motion.button>
  );
}

function Petal({
  i,
  color,
  progress,
}: {
  i: number;
  color: string;
  progress: ReturnType<typeof useMotionValue<number>>;
}) {
  // Each petal fills during its sixth of the hold; unfilled petals are outlined.
  const fill = useTransform(progress, [i / 6, (i + 1) / 6], [0, 1], { clamp: true });
  const scale = useTransform(fill, [0, 0.6, 1], [1, 1.25, 1]);
  return (
    <g transform={`rotate(${i * 60} 32 32)`}>
      <rect
        x="28"
        y="5"
        width="8"
        height="24"
        rx="4"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
      />
      <motion.rect
        x="28"
        y="5"
        width="8"
        height="24"
        rx="4"
        fill={color}
        style={{
          opacity: fill,
          scaleY: scale,
          transformBox: "fill-box",
          transformOrigin: "50% 100%",
        }}
      />
    </g>
  );
}
