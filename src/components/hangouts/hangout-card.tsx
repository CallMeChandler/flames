"use client";
import Link from "next/link";
import { Chip, DemoBadge } from "@/components/ui/chip";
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
};

export function when(startsAt: string, endsAt: string) {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const day = s.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  const t = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} · ${t(s)}–${t(e)}`;
}

const STATUS: Record<string, string> = { FULL: "Full", CANCELLED: "Cancelled", COMPLETED: "Ended" };

export function HangoutCard({ h }: { h: HangoutCardData }) {
  const cat = HANGOUT_CATEGORIES.find((c) => c.value === h.category)?.label ?? h.category;
  return (
    <Link
      href={`/hangouts/${h.id}`}
      className="bg-surface shadow-soft ring-line block rounded-[24px] p-5 ring-1 transition hover:-translate-y-0.5"
    >
      <div className="flex items-center gap-2">
        <Chip tone="hangout">{cat}</Chip>
        {STATUS[h.status] ? <Chip>{STATUS[h.status]}</Chip> : null}
        {h.isHost ? (
          <Chip>Hosting</Chip>
        ) : h.myStatus === "ACCEPTED" ? (
          <Chip tone="hangout">Going</Chip>
        ) : h.myStatus === "REQUESTED" ? (
          <Chip>Requested</Chip>
        ) : null}
        {h.isDemo ? <DemoBadge /> : null}
      </div>
      <h3 className="display mt-3 text-2xl leading-tight font-semibold">{h.title}</h3>
      <p className="text-ink-2 mt-1.5 text-sm">{when(h.startsAt, h.endsAt)}</p>
      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-ink-2 flex items-center gap-2">
          {}
          {h.host?.photoUrl ? (
            <img src={h.host.photoUrl} alt="" className="size-7 rounded-full object-cover" />
          ) : null}
          {h.host?.displayName} · 📍 {h.hotspot?.name ?? "TBA"}
        </span>
        <span
          className="font-semibold tabular-nums"
          aria-label={`${h.accepted} of ${h.capacity} going`}
        >
          {h.accepted}/{h.capacity}
        </span>
      </div>
    </Link>
  );
}
