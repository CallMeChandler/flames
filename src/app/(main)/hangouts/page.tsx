"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { buttonClass } from "@/components/ui/button-class";
import { Art } from "@/components/paper/sticker";
import { Segmented } from "@/components/ui/segmented";
import { ToggleChip } from "@/components/ui/chip";
import { CampusMap, type Spot } from "@/components/hangouts/campus-map";
import { RightNow } from "@/components/hangouts/right-now";
import { HangoutCard, type HangoutCardData } from "@/components/hangouts/hangout-card";
import { HANGOUT_CATEGORIES } from "@/lib/validation/domain";

type Me = { modes: { mode: string; enabled: boolean; paused: boolean }[] };

export default function HangoutsPage() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  if (me.isLoading) return <LoadingList />;
  const mode = me.data?.modes.find((m) => m.mode === "HANGOUTS");
  if (me.data && (!mode?.enabled || mode.paused))
    return (
      <div>
        <PageHeader title="Hangouts" />
        <EmptyState
          art={<Art name="pin" size={76} />}
          title={mode?.enabled ? "Hangouts is paused" : "Hangouts is off"}
          body="Turn it on in Settings to see plans on campus and put up your own. It's separate from dating and friends."
          action={
            <Link href="/settings" className={buttonClass("primary")}>
              Open settings
            </Link>
          }
        />
      </div>
    );
  return <Board />;
}

function Board() {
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
    enabled: view !== "mine",
    // Plans for the next few minutes go stale quickly.
    refetchInterval: 20_000,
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
  // On the board, plans for right now have their own place at the top.
  const board = (q.data?.items ?? []).filter((h) => view !== "feed" || !h.quick);
  return (
    <div>
      <PageHeader
        title="Hangouts"
        subtitle="Small plans at campus spots. Tear off a tab to join one."
        right={
          <Link href="/hangouts/new" className={buttonClass("primary")}>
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
            { value: "feed", label: "Board", tone: "hangout" },
            { value: "map", label: "Map", tone: "hangout" },
            { value: "mine", label: "Mine", tone: "hangout" },
          ]}
        />
      </div>
      {view === "feed" ? (
        <RightNow items={all.data?.items ?? []} spots={spots.data?.items ?? []} />
      ) : null}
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
      {view === "map" && spots.data ? (
        <div
          className="flex scrollbar-none gap-2 overflow-x-auto px-4 pb-5"
          role="group"
          aria-label="All spots"
        >
          {spots.data.items.map((s) => (
            <ToggleChip
              key={s.id}
              selected={spot === s.id}
              onClick={() => setSpot(spot === s.id ? null : s.id)}
            >
              {s.name}
              {counts.get(s.id) ? <span className="tabular-nums">{counts.get(s.id)}</span> : null}
            </ToggleChip>
          ))}
        </div>
      ) : null}
      {view === "map" && spot ? (
        <h2 className="display px-5 pb-4 text-2xl">
          {spots.data?.items.find((s) => s.id === spot)?.name}
        </h2>
      ) : null}
      <div className="space-y-7 px-4 pb-6">
        {view === "map" && !spot ? (
          <p className="text-ink-2 px-2 text-sm">Pick a spot to see what&apos;s happening there.</p>
        ) : q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !board.length ? (
          <EmptyState
            art={<Art name="pin" size={76} />}
            title={
              view === "mine"
                ? "No plans yet"
                : view === "map"
                  ? "Nothing here yet"
                  : "The board is empty"
            }
            body={
              view === "mine"
                ? "Hangouts you host or join appear here."
                : "Put up the first notice. A walk or a cup of chai is plenty."
            }
            action={
              <Link href="/hangouts/new" className={buttonClass("primary")}>
                Host a hangout
              </Link>
            }
          />
        ) : (
          board.map((h) => <HangoutCard key={h.id} h={h} />)
        )}
      </div>
    </div>
  );
}
