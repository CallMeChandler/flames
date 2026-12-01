"use client";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "./cn";

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; tone?: "spark" | "circle" | "hangout" }[];
  label: string;
}) {
  const id = useId();
  return (
    <div
      role="tablist"
      aria-label={label}
      className="bg-surface-2 ring-line relative inline-flex rounded-full p-1 ring-1"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative z-10 h-9 rounded-full px-5 text-sm font-semibold transition-colors",
              active ? "text-bg" : "text-ink-2 hover:text-ink",
            )}
          >
            {active ? (
              <motion.span
                layoutId={`seg-${id}`}
                className={cn(
                  "absolute inset-0 -z-10 rounded-full",
                  o.tone === "circle"
                    ? "bg-violet-ink dark:bg-violet"
                    : o.tone === "hangout"
                      ? "bg-amber-ink"
                      : "bg-ink",
                )}
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            ) : null}
            <span className={cn(active && o.tone === "circle" && "dark:text-[#151116]")}>
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
