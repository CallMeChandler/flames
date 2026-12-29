"use client";
import Link from "next/link";
import { Chip, DemoBadge } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { fitWords, tiltFor } from "@/components/paper/paper";
import { Art } from "@/components/paper/sticker";
import { HANGOUT_CATEGORIES } from "@/lib/validation/domain";

export type HangoutCardData = {
  id: string;
  title: string;
  category: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  accepted: number;
  joinPolicy: string;
  visibility: string;
  status: string;
  hotspot: { id: string; name: string; isDemo: boolean } | null;
  host: { displayName: string; photoUrl: string | null } | null;
  isHost: boolean;
  myStatus: string | null;
  isDemo: boolean;
  quick: boolean;
};

export function when(startsAt: string, endsAt: string) {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const day = s.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day}, ${t(s)} to ${t(e)}`;
}

const STATUS: Record<string, string> = { FULL: "Full", CANCELLED: "Cancelled", COMPLETED: "Ended" };

/** Each kind of plan has its own paper and picture, so the board can be scanned at a glance. */
export const CATEGORY_LOOK: Record<string, { paper: string; art: string }> = {
  food: { paper: "bg-chart-orange", art: "pizza" },
  study: { paper: "bg-chart-sky", art: "books" },
  sports: { paper: "bg-chart-mint", art: "ball" },
  music: { paper: "bg-chart-pink", art: "guitar" },
  games: { paper: "bg-chart-lilac", art: "game" },
  walk: { paper: "bg-chart-mint", art: "run" },
  creative: { paper: "bg-chart-yellow", art: "camera" },
  other: { paper: "bg-chart-yellow", art: "wave" },
};
export const lookFor = (category: string) => CATEGORY_LOOK[category] ?? CATEGORY_LOOK.other!;

/** A notice on the board, with a tear-off tab for every spot. Missing tabs are people going. */
export function HangoutCard({ h }: { h: HangoutCardData }) {
  const look = lookFor(h.category);
  const cat = HANGOUT_CATEGORIES.find((c) => c.value === h.category)?.label ?? h.category;
  const mine = h.isHost
    ? "You're hosting"
    : h.myStatus === "ACCEPTED"
      ? "You're going"
      : h.myStatus === "REQUESTED"
        ? "You asked to join"
        : null;
  return (
    <Link
      href={`/hangouts/${h.id}`}
      className="on-paper group relative block pt-3 transition-transform duration-200 hover:!rotate-0"
      style={{ rotate: `${tiltFor(h.id, 1.3)}deg` }}
    >
      <Art name="pin" size={34} className="absolute top-0 left-1/2 z-10 -translate-x-1/2" />
      <div className={cn("shadow-soft rounded-t-[8px] px-5 pt-7 pb-5", look.paper)}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="@container">
              <h3
                className="display leading-[1.02] break-words"
                style={{ fontSize: fitWords(h.title, 1.9) }}
              >
                {h.title}
              </h3>
            </div>
            <p className="mt-2 font-semibold">{when(h.startsAt, h.endsAt)}</p>
            <p className="text-ink-2 mt-0.5 text-[15px]">
              {h.hotspot?.name ?? "Place to be decided"}, with {h.host?.displayName ?? "a member"}
            </p>
          </div>
          <Art name={look.art} size={58} className="rotate-6" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="sr-only">{cat}</span>
          {STATUS[h.status] ? <Chip>{STATUS[h.status]}</Chip> : null}
          {mine ? <Chip>{mine}</Chip> : null}
          {h.isDemo ? <DemoBadge /> : null}
          <span className="text-ink-2 ml-auto text-sm font-medium tabular-nums">
            {h.accepted} of {h.capacity} going
          </span>
        </div>
      </div>
      <TearTabs capacity={h.capacity} accepted={h.accepted} paper={look.paper} />
    </Link>
  );
}

export const MAX_TABS = 8;
/** One tab per spot up to eight; bigger plans show the same proportion torn off. */
export const tabState = (capacity: number, accepted: number) => {
  const tabs = Math.min(capacity, MAX_TABS);
  const free = capacity - accepted;
  const left = free <= 0 ? 0 : Math.max(1, Math.round((free / capacity) * tabs));
  return { tabs, left };
};

function TearTabs({
  capacity,
  accepted,
  paper,
}: {
  capacity: number;
  accepted: number;
  paper: string;
}) {
  const { tabs, left } = tabState(capacity, accepted);
  return (
    <div className="flex" aria-hidden>
      {Array.from({ length: tabs }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-8 flex-1 border-t-2 border-dashed border-[rgb(20_26_60/0.35)]",
            i < tabs - left
              ? ""
              : cn(paper, "border-l border-l-[rgb(20_26_60/0.25)] first:border-l-0"),
          )}
        />
      ))}
    </div>
  );
}
