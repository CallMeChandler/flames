"use client";
import { HandWaving, Minus, Plus } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Art } from "@/components/paper/sticker";
import { PAPER_BG, paperFor, tiltFor } from "@/components/paper/paper";
import { Button, IconButton } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Toggle } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client/api";
import { QUICK_LASTS_MINUTES, QUICK_PLANS, QUICK_STARTS } from "@/lib/validation/domain";
import type { Spot } from "./campus-map";
import { lookFor, type HangoutCardData } from "./hangout-card";

/** Where people usually end up comes first; the rest follow, with food before everything else. */
const FIRST = ["Laxmi Canteen", "Pahan", "Chhotu Ka Dhaba", "Turchi", "Chunnu Pan Shop"];
const rank = (s: Spot) => {
  const i = FIRST.indexOf(s.name);
  return i >= 0 ? i : s.category === "food" ? 10 : 20;
};
const SHOWN = 6;

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** Plans that start within half an hour, and the button to put one up. */
export function RightNow({ items, spots }: { items: HangoutCardData[]; spots: Spot[] }) {
  const [open, setOpen] = useState(false);
  const now = useNow(10_000);
  const live = items.filter((h) => h.quick && new Date(h.endsAt).getTime() > now);
  const mine = live.some((h) => h.isHost);
  return (
    <section aria-label="Free right now" className="px-4 pb-6">
      {!mine ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-night rounded-paper shadow-lift group flex w-full items-center gap-4 p-4 text-left text-white transition-transform duration-150 active:scale-[0.98]"
        >
          <Art
            name="wave"
            size={54}
            className="origin-bottom-right transition-transform duration-300 group-hover:rotate-[18deg]"
          />
          <span>
            <span className="display block text-2xl leading-tight">Free right now?</span>
            <span className="block text-[15px] text-white/85">
              Chai, food or a sutta break: say where you&apos;ll be in 10 minutes and see who turns
              up.
            </span>
          </span>
        </button>
      ) : null}
      <ul className={cn("space-y-3", !mine && live.length > 0 && "mt-4")}>
        <AnimatePresence initial={false}>
          {live.map((h) => (
            <motion.li
              key={h.id}
              layout
              initial={{ opacity: 0, y: -24, rotate: -4 }}
              animate={{ opacity: 1, y: 0, rotate: tiltFor(h.id, 0.8) }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <LiveNote h={h} now={now} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <QuickSheet open={open} onClose={() => setOpen(false)} spots={spots} />
    </section>
  );
}

function LiveNote({ h, now }: { h: HangoutCardData; now: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const minutesTo = (d: string) => Math.max(1, Math.round((new Date(d).getTime() - now) / 60_000));
  const started = new Date(h.startsAt).getTime() <= now;
  const wait = minutesTo(h.startsAt);
  const left = minutesTo(h.endsAt);
  // The ring empties as the start gets closer, then again as the plan runs out.
  const part = started ? left / QUICK_LASTS_MINUTES : wait / QUICK_STARTS[QUICK_STARTS.length - 1]!;
  const going = h.isHost || h.myStatus === "ACCEPTED";
  async function join() {
    setBusy(true);
    try {
      await api(`/api/hangouts/${h.id}/join`, { body: {} });
      toast(`You're in. Head to ${h.hotspot?.name ?? "the spot"}.`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't join. Try again.", "error");
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: ["hangouts"] });
    }
  }
  return (
    <div
      className={cn(
        "on-paper shadow-soft relative flex items-center gap-4 rounded-[8px] p-4",
        PAPER_BG[paperFor(h.id)],
      )}
    >
      <div className="relative size-[68px] shrink-0" aria-hidden>
        <svg viewBox="0 0 68 68" className="size-full -rotate-90">
          <circle
            cx="34"
            cy="34"
            r="29"
            fill="#fff"
            stroke="rgb(20 26 60 / 0.18)"
            strokeWidth="6"
          />
          <motion.circle
            cx="34"
            cy="34"
            r="29"
            fill="none"
            stroke="#141a3c"
            strokeWidth="6"
            strokeLinecap="round"
            initial={false}
            animate={{ pathLength: Math.min(1, Math.max(0.02, part)) }}
            transition={{ duration: 0.6 }}
          />
        </svg>
        <span className="absolute inset-0 grid place-content-center text-center leading-none">
          <span className="text-xl font-bold tabular-nums">{started ? left : wait}</span>
          <span className="mt-0.5 text-[11px] font-semibold">{started ? "left" : "min"}</span>
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-lg leading-tight font-bold">
          {/* Covers the whole note, with the button above it. */}
          <Link href={`/hangouts/${h.id}`} className="after:absolute after:inset-0">
            {h.hotspot?.name ?? h.title}
          </Link>
        </h3>
        <p className="text-[15px] leading-snug">
          {h.isHost ? "You" : (h.host?.displayName ?? "A member")}, {h.title.toLowerCase()}
        </p>
        <p className="text-ink-2 mt-0.5 text-sm">
          <span className="sr-only">
            {started ? `Started, ${left} minutes left. ` : `Starts in ${wait} minutes. `}
          </span>
          {h.accepted} of {h.capacity} going
        </p>
      </div>
      {going ? (
        <Art name={lookFor(h.category).art} size={44} />
      ) : h.status === "FULL" ? (
        <span className="text-sm font-semibold">Full</span>
      ) : (
        <Button
          variant="ink"
          size="sm"
          loading={busy}
          onClick={join}
          aria-label={`Join ${h.host?.displayName ?? "them"} at ${h.hotspot?.name ?? "the spot"}`}
          className="relative z-10"
        >
          Join
        </Button>
      )}
    </div>
  );
}

function QuickSheet({
  open,
  onClose,
  spots,
}: {
  open: boolean;
  onClose: () => void;
  spots: Spot[];
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const ordered = [...spots].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  const [plan, setPlan] = useState<string>(QUICK_PLANS[0].value);
  const [picked, setPicked] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number>(10);
  const [others, setOthers] = useState(4);
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const spot = picked ?? ordered[0]?.id ?? null;
  const shown = all ? ordered : ordered.filter((s, i) => i < SHOWN || s.id === spot);

  async function post() {
    if (!spot) return;
    setBusy(true);
    try {
      await api("/api/hangouts/quick", {
        body: {
          plan,
          hotspotId: spot,
          inMinutes: minutes,
          capacity: others + 1,
          visibility: friendsOnly ? "FRIENDS" : "MEMBERS",
        },
      });
      await qc.invalidateQueries({ queryKey: ["hangouts"] });
      toast("It's up. We'll tell you when someone joins.", "success");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't go up. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Free right now"
      description={`It takes itself down ${QUICK_LASTS_MINUTES} minutes after it starts.`}
      footer={
        <Button size="lg" block loading={busy} disabled={!spot} onClick={post}>
          <HandWaving size={22} weight="bold" aria-hidden />
          Put it up
        </Button>
      }
    >
      <div className="space-y-6">
        <fieldset>
          <legend className="mb-2 font-semibold">What for?</legend>
          <div className="grid grid-cols-5 gap-1.5">
            {QUICK_PLANS.map((p) => (
              <button
                key={p.value}
                type="button"
                aria-pressed={plan === p.value}
                onClick={() => setPlan(p.value)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 text-[13px] leading-tight font-semibold transition-transform duration-150 active:scale-95",
                  plan === p.value
                    ? "on-paper bg-chart-yellow shadow-soft -rotate-2"
                    : "bg-surface ring-line-strong ring-1",
                )}
              >
                <Art name={p.art} size={38} />
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">Where?</legend>
          {ordered.length ? (
            <div className="flex flex-wrap gap-2">
              {shown.map((s) => (
                <ToggleChip key={s.id} selected={spot === s.id} onClick={() => setPicked(s.id)}>
                  {s.name}
                </ToggleChip>
              ))}
              {!all && ordered.length > shown.length ? (
                <Button variant="ghost" size="sm" onClick={() => setAll(true)}>
                  All {ordered.length} spots
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-ink-2">No campus spots are listed yet.</p>
          )}
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-semibold">Starting in?</legend>
          <div className="grid grid-cols-4 gap-2">
            {QUICK_STARTS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className={cn(
                  "h-12 rounded-full text-[15px] font-semibold tabular-nums transition-transform duration-150 active:scale-95",
                  minutes === m ? "bg-ink text-bg" : "bg-surface ring-line-strong ring-1",
                )}
              >
                {m} min
              </button>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center justify-between gap-4">
          <p className="font-semibold" id="quick-others">
            How many can join?
          </p>
          <div className="flex items-center gap-2" role="group" aria-labelledby="quick-others">
            <IconButton
              label="One fewer"
              tone="raised"
              disabled={others <= 1}
              onClick={() => setOthers(others - 1)}
            >
              <Minus size={20} weight="bold" aria-hidden />
            </IconButton>
            <span className="w-8 text-center text-xl font-bold tabular-nums" aria-live="polite">
              {others}
            </span>
            <IconButton
              label="One more"
              tone="raised"
              disabled={others >= 7}
              onClick={() => setOthers(others + 1)}
            >
              <Plus size={20} weight="bold" aria-hidden />
            </IconButton>
          </div>
        </div>
        <Toggle
          checked={friendsOnly}
          onChange={setFriendsOnly}
          label="Friends only"
          description="Otherwise everyone in Hangouts can see your name and this spot until it ends."
        />
      </div>
    </Sheet>
  );
}
