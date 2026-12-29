"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FlamesPlay, flamesDuration } from "./flames-play";
import { cn } from "@/components/ui/cn";
import { PAPER_BG, paperFor } from "@/components/paper/paper";
import { Art } from "@/components/paper/sticker";
import { Tape } from "@/components/paper/tape";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";

type Reveal = {
  matchId: string;
  source: "LIKE" | "CRUSH";
  conversationId: string | null;
  me: { displayName: string; photoUrl: string | null };
  other: { displayName: string; photoUrl: string | null };
};

/** Polls for committed matches the viewer hasn't celebrated yet; shows each once. */
export function RevealHost() {
  const q = useQuery({
    queryKey: ["reveals"],
    queryFn: () => api<{ items: Reveal[] }>("/api/matches/reveals"),
    refetchInterval: 45_000,
  });
  const qc = useQueryClient();
  // Closed ones stay closed here even if a refetch lands before the server has saved it.
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const current = q.data?.items.find((r) => !closed.has(r.matchId)) ?? null;
  function dismiss(r: Reveal) {
    setClosed((s) => new Set(s).add(r.matchId));
    qc.invalidateQueries({ queryKey: ["conversations"] });
    // If this fails, the reveal comes back the next time the app is opened.
    void api(`/api/matches/${r.matchId}/reveal-seen`, { body: {} }).catch(() => {});
  }
  return (
    <AnimatePresence>
      {current ? (
        <Celebration key={current.matchId} reveal={current} onClose={() => dismiss(current)} />
      ) : null}
    </AnimatePresence>
  );
}

/**
 * A match, played as a round of FLAMES with your two names. The buttons are there from the
 * start, so nobody has to sit through it.
 */
function Celebration({ reveal, onClose }: { reveal: Reveal; onClose: () => void }) {
  const router = useRouter();
  const primary = useRef<HTMLButtonElement>(null);
  const crush = reveal.source === "CRUSH";
  const paper = PAPER_BG[paperFor(reveal.other.displayName)];
  const doneAt = flamesDuration(reveal.me.displayName, reveal.other.displayName);
  useEffect(() => {
    const t = setTimeout(() => primary.current?.focus({ preventScroll: true }), 400);
    const buzz = setTimeout(
      () => "vibrate" in navigator && navigator.vibrate([20, 40, 30]),
      doneAt * 1000,
    );
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      clearTimeout(buzz);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, doneAt]);
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-title"
      className={cn(
        "on-paper fixed inset-0 z-[70] flex flex-col items-center overflow-y-auto px-5",
        paper,
      )}
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", stiffness: 210, damping: 28 }}
    >
      <div className="pt-safe pb-safe m-auto w-full max-w-md py-8 [--safe-min:2rem]">
        <div className="relative mx-auto h-44 w-64" aria-hidden>
          {[reveal.me, reveal.other].map((p, i) => (
            <motion.div
              key={i}
              className="shadow-lift absolute top-2 size-36 rounded-[5px] bg-white p-2 pb-6"
              style={{ left: i ? "auto" : 0, right: i ? 0 : "auto" }}
              initial={{ x: i ? 220 : -220, rotate: i ? 30 : -30 }}
              animate={{ x: 0, rotate: i ? 6 : -6 }}
              transition={{ type: "spring", stiffness: 170, damping: 17, delay: 0.15 + i * 0.1 }}
            >
              {p.photoUrl ? (
                <img src={p.photoUrl} alt="" className="size-full rounded-[2px] object-cover" />
              ) : (
                <span className="bg-chart-sky block size-full rounded-[2px]" />
              )}
            </motion.div>
          ))}
          <Tape className="top-1 left-1/2 -translate-x-1/2 -rotate-3" />
          <motion.div
            className="absolute -bottom-3 left-1/2 z-10"
            initial={{ x: "-50%", scale: 0, rotate: -30 }}
            animate={{ x: "-50%", scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 500, damping: 15, delay: doneAt }}
          >
            <span className="die-cut block">
              <Art name="heart" size={68} />
            </span>
          </motion.div>
        </div>
        <h2 id="reveal-title" className="display mt-7 text-center text-[2.3rem] leading-[1.05]">
          {crush ? "So, it wasn't just you." : "Some connections just click."}
        </h2>
        <p className="mt-2 text-center">
          {crush
            ? `You and ${reveal.other.displayName} had each other on your crush lists.`
            : `You and ${reveal.other.displayName} liked each other.`}
        </p>
        <div className="shadow-lift bg-surface ruled mt-6 -rotate-1 rounded-[8px] px-4 pt-6 pb-7">
          <FlamesPlay a={reveal.me.displayName} b={reveal.other.displayName} />
        </div>
        <div className="mt-7 grid gap-3">
          {reveal.conversationId ? (
            <Button
              ref={primary}
              size="lg"
              variant="ink"
              onClick={() => {
                onClose();
                router.push(`/chats/${reveal.conversationId}`);
              }}
            >
              Say hello
            </Button>
          ) : null}
          <Button size="lg" variant="ghost" className="hover:bg-white/40" onClick={onClose}>
            Keep exploring
          </Button>
        </div>
      </div>
      <p className="sr-only" role="status">
        {crush ? "Mutual crush" : "New match"} with {reveal.other.displayName}
      </p>
    </motion.div>
  );
}
