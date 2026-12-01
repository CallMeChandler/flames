"use client";
import type { ReactNode } from "react";
import { cn } from "./cn";

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "spark" | "circle" | "hangout";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium",
        tone === "neutral" && "bg-surface-2 text-ink-2",
        tone === "spark" && "text-coral-ink bg-[color-mix(in_oklab,var(--coral)_14%,transparent)]",
        tone === "circle" &&
          "text-violet-ink bg-[color-mix(in_oklab,var(--violet)_18%,transparent)]",
        tone === "hangout" &&
          "text-amber-ink bg-[color-mix(in_oklab,var(--amber)_22%,transparent)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ToggleChip({
  selected,
  onClick,
  children,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "tap inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-all duration-150 active:scale-95 disabled:opacity-40",
        selected
          ? "bg-ink text-bg"
          : "bg-surface text-ink ring-line-strong hover:bg-surface-2 ring-1",
      )}
    >
      {selected ? <span aria-hidden>✓</span> : null}
      {children}
    </button>
  );
}

export function VerifiedBadge({ compact }: { compact?: boolean }) {
  return (
    <span
      className="bg-surface/90 text-ink ring-line inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 backdrop-blur"
      title="Photo Verified: their photos matched a live selfie check. This doesn't verify age or enrollment."
    >
      <svg viewBox="0 0 16 16" className="text-coral-ink size-3.5" aria-hidden>
        <path
          fill="currentColor"
          d="M8 0l2 2.2 3-.3.3 3L16 8l-2.2 2 .3 3-3 .3L8 16l-2-2.2-3 .3-.3-3L0 8l2.2-2-.3-3 3-.3z"
        />
        <path
          d="M5 8.2l2 2 4-4.2"
          stroke="#fff"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {compact ? <span className="sr-only">Photo Verified</span> : "Photo Verified"}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span
      className="bg-ink text-bg inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase"
      title="Synthetic demo data — not a real person or place"
    >
      Demo
    </span>
  );
}
