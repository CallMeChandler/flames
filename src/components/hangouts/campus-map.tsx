"use client";
import { motion } from "motion/react";
import { useMemo, type MouseEvent } from "react";
import { cn } from "@/components/ui/cn";
import { CAMPUS, CAMPUS_H, CAMPUS_W } from "./campus-geometry";

export type Spot = {
  id: string;
  name: string;
  category: string;
  /** 0 to 1000 on each axis; null until staff place it. */
  mapX: number | null;
  mapY: number | null;
  isDemo: boolean;
};
type Pinned = Spot & { mapX: number; mapY: number };
export const isPinned = (s: Spot): s is Pinned => s.mapX !== null && s.mapY !== null;

const PIN: Record<string, string> = {
  food: "var(--color-chart-orange)",
  outdoors: "var(--color-chart-mint)",
  sports: "var(--color-chart-sky)",
};
const LABEL = 36;
const tint = (v: string, pct: number) => `color-mix(in oklab, ${v} ${pct}%, transparent)`;

type Box = { l: number; t: number; r: number; b: number };
/** Puts each name beside its pin on the first side where it doesn't run into anything. */
function placeLabels(spots: Pinned[], first: string | null) {
  const y = (s: Pinned) => (s.mapY * CAMPUS_H) / 1000;
  const taken: (Box & { id: string })[] = spots.map((s) => ({
    id: s.id,
    l: s.mapX - 28,
    r: s.mapX + 28,
    t: y(s) - 28,
    b: y(s) + 28,
  }));
  const out = new Map<string, { x: number; y: number; anchor: "start" | "end" | "middle" }>();
  for (const s of [...spots].sort((a, b) => Number(b.id === first) - Number(a.id === first))) {
    const w = s.name.length * LABEL * 0.5;
    const h = LABEL * 0.95;
    const cy = y(s);
    const sides = [
      { anchor: "start" as const, x: s.mapX + 38, y: cy + 11, l: s.mapX + 38, t: cy - h / 2 },
      { anchor: "end" as const, x: s.mapX - 38, y: cy + 11, l: s.mapX - 38 - w, t: cy - h / 2 },
      { anchor: "middle" as const, x: s.mapX, y: cy - 34, l: s.mapX - w / 2, t: cy - 34 - h },
      { anchor: "middle" as const, x: s.mapX, y: cy + 58, l: s.mapX - w / 2, t: cy + 30 },
    ];
    for (const c of sides) {
      const box = { l: c.l, r: c.l + w, t: c.t, b: c.t + h };
      if (box.l < 8 || box.r > CAMPUS_W - 8 || box.t < 8 || box.b > CAMPUS_H - 8) continue;
      if (
        taken.some((o) => o.id !== s.id && o.l < box.r && o.r > box.l && o.t < box.b && o.b > box.t)
      )
        continue;
      taken.push({ ...box, id: `${s.id}-label` });
      out.set(s.id, { x: c.x, y: c.y, anchor: c.anchor });
      break;
    }
  }
  return out;
}

/**
 * The campus, drawn from OpenStreetMap's roads and buildings (see scripts/build-campus-map.ts).
 * Pins are places staff have listed. It never shows where a person is.
 */
export function CampusMap({
  spots,
  selected,
  onSelect,
  counts,
  onPlace,
}: {
  spots: Spot[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  counts?: Map<string, number>;
  /** Staff only: called with the position that was clicked. */
  onPlace?: (x: number, y: number) => void;
}) {
  const pins = useMemo(() => spots.filter(isPinned), [spots]);
  const labels = useMemo(() => placeLabels(pins, selected), [pins, selected]);
  const place = (e: MouseEvent<HTMLElement>) => {
    if (!onPlace) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = (v: number) => Math.min(1000, Math.max(0, Math.round(v * 1000)));
    onPlace(at((e.clientX - r.left) / r.width), at((e.clientY - r.top) / r.height));
  };
  return (
    <figure className="bg-surface shadow-soft-2 rounded-paper overflow-hidden">
      <div className={cn("relative", onPlace && "cursor-crosshair")} onClick={place}>
        <svg
          viewBox={`0 0 ${CAMPUS_W} ${CAMPUS_H}`}
          className="block w-full"
          role="group"
          aria-label="Campus map of hangout spots"
        >
          <path d={CAMPUS.wood} fill={tint("var(--color-chart-mint)", 35)} />
          <path d={CAMPUS.green} fill={tint("var(--color-chart-mint)", 75)} />
          <path d={CAMPUS.water} fill={tint("var(--color-chart-sky)", 75)} />
          <path
            d={CAMPUS.river}
            fill="none"
            stroke={tint("var(--color-chart-sky)", 75)}
            strokeWidth="26"
            strokeLinejoin="round"
          />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path
              d={CAMPUS.rail}
              stroke={tint("var(--ink)", 35)}
              strokeWidth="5"
              strokeDasharray="16 12"
            />
            <path
              d={CAMPUS.paths}
              stroke={tint("var(--ink)", 22)}
              strokeWidth="4"
              strokeDasharray="3 10"
            />
            <path d={CAMPUS.roads} stroke={tint("var(--ink)", 20)} strokeWidth="11" />
          </g>
          <path d={CAMPUS.buildings} fill={tint("var(--ink)", 26)} fillRule="evenodd" />
          {pins.map((s) => {
            const active = selected === s.id;
            const n = counts?.get(s.id) ?? 0;
            const y = (s.mapY * CAMPUS_H) / 1000;
            const label = labels.get(s.id);
            return (
              <g key={s.id}>
                <g transform={`translate(${s.mapX} ${y})`}>
                  <motion.g
                    initial={false}
                    animate={{ scale: active ? 1.3 : 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  >
                    <circle
                      r={n ? 27 : 17}
                      fill={active ? "var(--pen-fill)" : (PIN[s.category] ?? "#ffd84d")}
                      stroke="var(--ink)"
                      strokeWidth="4.5"
                    />
                    {n ? (
                      <text
                        textAnchor="middle"
                        dy="10"
                        fontSize="29"
                        fontWeight="700"
                        fill={active ? "var(--on-accent)" : "#141a3c"}
                      >
                        {n}
                      </text>
                    ) : null}
                  </motion.g>
                </g>
                {label ? (
                  <text
                    x={label.x}
                    y={label.y}
                    textAnchor={label.anchor}
                    fontSize={LABEL}
                    className="hand font-bold"
                    fill="var(--ink)"
                    stroke="var(--surface)"
                    strokeWidth="9"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    aria-hidden
                  >
                    {s.name}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {onPlace
          ? null
          : pins.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelect(selected === s.id ? null : s.id)}
                aria-pressed={selected === s.id}
                aria-label={`${s.name}: ${counts?.get(s.id) ?? 0} hangouts`}
                className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ left: `${s.mapX / 10}%`, top: `${s.mapY / 10}%` }}
              />
            ))}
      </div>
      <figcaption className="text-ink-2 border-line border-t px-4 py-2.5 text-xs">
        Pins are places, never people. FLAMES doesn&apos;t use your location. Map data ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          OpenStreetMap contributors
        </a>
        .
      </figcaption>
    </figure>
  );
}
