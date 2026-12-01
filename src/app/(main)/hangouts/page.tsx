"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { Segmented } from "@/components/ui/segmented";
import { ToggleChip } from "@/components/ui/chip";
import { CampusMap, type Spot } from "@/components/hangouts/campus-map";
import { HangoutCard, type HangoutCardData } from "@/components/hangouts/hangout-card";
import { HANGOUT_CATEGORIES } from "@/lib/validation/domain";

export default function HangoutsPage() {
  const [view, setView] = useState<"feed" | "map" | "mine">("feed");
  const [spot, setSpot] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const params = new URLSearchParams();
  if (view === "mine") params.set("mine", "1");
  if (spot && view !== "mine") params.set("hotspotId", spot);
  if (cat && view !== "mine") params.set("category", cat);
  const q = useQuery({
    queryKey: ["hangouts", params.toString()],
    queryFn: () => api<{ items: HangoutCardData[] }>(`/api/hangouts?${params}`),
  });
  const all = useQuery({
    queryKey: ["hangouts", "all"],
    queryFn: () => api<{ items: HangoutCardData[] }>("/api/hangouts"),
    enabled: view === "map",
  });
  const spots = useQuery({
    queryKey: ["hotspots"],
    queryFn: () => api<{ items: Spot[] }>("/api/hotspots"),
  });
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    all.data?.items.forEach(
      (h) => h.hotspot && m.set(h.hotspot.id, (m.get(h.hotspot.id) ?? 0) + 1),
    );
    return m;
  }, [all.data]);
  return (
    <div>
      <PageHeader
        title="Hangouts"
        subtitle="Small plans at public campus spots."
        right={
          <Link
            href="/hangouts/new"
            className="bg-amber-ink dark:bg-amber inline-flex h-11 items-center rounded-2xl px-4 font-semibold text-white dark:text-[#151116]"
          >
            Host
          </Link>
        }
      />
      <div className="px-5 pb-4">
        <Segmented
          label="Hangouts view"
          value={view}
          onChange={(v) => {
            setView(v);
            setSpot(null);
          }}
          options={[
            { value: "feed", label: "Feed", tone: "hangout" },
            { value: "map", label: "Map", tone: "hangout" },
            { value: "mine", label: "Mine", tone: "hangout" },
          ]}
        />
      </div>
      {view === "map" ? (
        <div className="px-3 pb-4">
          {spots.data ? (
            <CampusMap
              spots={spots.data.items}
              selected={spot}
              onSelect={setSpot}
              counts={counts}
            />
          ) : null}
        </div>
      ) : null}
      {view === "feed" ? (
        <div className="flex scrollbar-none gap-2 overflow-x-auto px-5 pb-4">
          {HANGOUT_CATEGORIES.map((c) => (
            <ToggleChip
              key={c.value}
              selected={cat === c.value}
              onClick={() => setCat(cat === c.value ? null : c.value)}
            >
              {c.label}
            </ToggleChip>
          ))}
        </div>
      ) : null}
      {spot ? (
        <p className="px-5 pb-2 text-sm font-medium">
          At {spots.data?.items.find((s) => s.id === spot)?.name}
        </p>
      ) : null}
      <div className="space-y-3 px-3">
        {view === "map" && !spot ? (
          <p className="text-ink-2 px-2 text-sm">Tap a spot to see what&apos;s happening there.</p>
        ) : q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState
            title={view === "mine" ? "No plans yet" : "Nothing planned yet"}
            body={
              view === "mine"
                ? "Hangouts you host or join appear here."
                : "Be the first — host something small."
            }
            action={
              <Link
                href="/hangouts/new"
                className="bg-ink text-bg inline-flex h-11 items-center rounded-2xl px-5 font-medium"
              >
                Host a hangout
              </Link>
            }
          />
        ) : (
          q.data.items.map((h) => <HangoutCard key={h.id} h={h} />)
        )}
      </div>
    </div>
  );
}
