"use client";
import { motion } from "motion/react";
import { cn } from "@/components/ui/cn";

export type Spot = {
  id: string;
  name: string;
  category: string;
  mapX: number;
  mapY: number;
  isDemo: boolean;
};

/**
 * Stylised, illustrative campus map (custom SVG, not geographic). Positions are curated
 * coordinates on this drawing — never user GPS. Placeholder art until the real inventory exists.
 */
export function CampusMap({
  spots,
  selected,
  onSelect,
  counts,
}: {
  spots: Spot[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  counts: Map<string, number>;
}) {
  return (
    <div className="bg-surface shadow-soft-2 rounded-paper relative overflow-hidden">
      <svg
        viewBox="0 0 1000 1000"
        className="block aspect-square w-full"
        role="group"
        aria-label="Campus map of hangout spots (illustrative)"
      >
        <defs>
          <pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="var(--line-strong)" />
          </pattern>
        </defs>
        <rect width="1000" height="1000" fill="url(#dots)" />
        <path
          d="M90 230 C 160 140, 330 170, 330 300 S 200 430, 120 380 S 40 300, 90 230Z"
          fill="color-mix(in oklab, var(--color-chart-mint) 60%, transparent)"
        />
        <path
          d="M40 600 C 300 560, 420 520, 520 430 S 760 380, 960 520"
          stroke="var(--surface-3)"
          strokeWidth="34"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M600 40 C 590 220, 640 380, 600 560 S 640 860, 700 980"
          stroke="var(--surface-3)"
          strokeWidth="26"
          fill="none"
          strokeLinecap="round"
        />
        <rect
          x="560"
          y="170"
          width="170"
          height="120"
          rx="28"
          fill="color-mix(in oklab, var(--color-chart-orange) 55%, transparent)"
        />
        <rect
          x="700"
          y="500"
          width="180"
          height="130"
          rx="28"
          fill="color-mix(in oklab, var(--color-chart-pink) 50%, transparent)"
        />
        <circle
          cx="860"
          cy="170"
          r="70"
          fill="color-mix(in oklab, var(--color-chart-yellow) 65%, transparent)"
        />
        {spots.map((s) => {
          const active = selected === s.id;
          const n = counts.get(s.id) ?? 0;
          return (
            <g key={s.id} transform={`translate(${s.mapX} ${s.mapY})`}>
              <motion.g
                initial={false}
                animate={{ scale: active ? 1.25 : 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 22 }}
              >
                <circle
                  r={n || active ? 36 : 17}
                  fill={active ? "var(--pen-fill)" : n ? "#ffd84d" : "var(--surface)"}
                  stroke="var(--ink)"
                  strokeWidth="4"
                />
                {n ? (
                  <text
                    textAnchor="middle"
                    dy="10"
                    fontSize="30"
                    fontWeight="700"
                    fill={active ? "var(--on-accent)" : n ? "#141a3c" : "var(--ink)"}
                  >
                    {n}
                  </text>
                ) : null}
              </motion.g>
            </g>
          );
        })}
      </svg>
      {/* Accessible, focusable hit targets layered over the SVG */}
      {spots.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onSelect(selected === s.id ? null : s.id)}
          aria-pressed={selected === s.id}
          aria-label={`${s.name}: ${counts.get(s.id) ?? 0} hangouts`}
          className={cn("absolute size-12 -translate-x-1/2 -translate-y-1/2 rounded-full")}
          style={{ left: `${s.mapX / 10}%`, top: `${s.mapY / 10}%` }}
        />
      ))}
      <p className="bg-surface text-ink-2 absolute bottom-2 left-3 rounded-md px-2 py-0.5 text-xs">
        A drawing, not a tracker. FLAMES never uses your location.
      </p>
    </div>
  );
}
