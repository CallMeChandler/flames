"use client";
import { Check, SealCheck } from "@phosphor-icons/react";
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
        tone === "spark" && "bg-chart-pink text-night",
        tone === "circle" && "bg-chart-lilac text-night",
        tone === "hangout" && "bg-chart-yellow text-night",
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
      {selected ? <Check weight="bold" className="size-3.5" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function VerifiedBadge({ compact }: { compact?: boolean }) {
  return (
    <span
      className="bg-surface text-ink shadow-soft inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-1.5 text-xs font-semibold"
      title="Photo Verified: their photos matched a live selfie check. This doesn't verify age or enrollment."
    >
      <SealCheck weight="fill" className="text-pen size-4" aria-hidden />
      {compact ? <span className="sr-only">Photo Verified</span> : "Photo Verified"}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span
      className="bg-ink text-bg inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
      title="Made-up demo data, not a person or place that exists"
    >
      Demo
    </span>
  );
}
