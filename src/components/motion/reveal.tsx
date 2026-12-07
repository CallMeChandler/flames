"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SparkBurst } from "./burst";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";

type Reveal = {
  matchId: string;
  source: "LIKE" | "CRUSH";
  conversationId: string | null;
  me: { displayName: string; photoUrl: string | null };
  other: { displayName: string; photoUrl: string | null };
};

const COLORS = ["#FF416C", "#FF7255", "#FFB76B"];

/** Polls for committed matches the viewer hasn't celebrated yet; shows each once. */
export function RevealHost() {
  const q = useQuery({
    queryKey: ["reveals"],
    queryFn: () => api<{ items: Reveal[] }>("/api/matches/reveals"),
    refetchInterval: 45_000,
  });
  const qc = useQueryClient();
  const current = q.data?.items[0] ?? null;
  async function dismiss(r: Reveal) {
    await api(`/api/matches/${r.matchId}/reveal-seen`, { body: {} }).catch(() => {});
    qc.setQueryData<{ items: Reveal[] }>(["reveals"], (d) => ({
      items: (d?.items ?? []).filter((x) => x.matchId !== r.matchId),
    }));
    qc.invalidateQueries({ queryKey: ["conversations"] });
  }
  return (
    <AnimatePresence>
      {current ? (
        <Celebration key={current.matchId} reveal={current} onClose={() => dismiss(current)} />
      ) : null}
    </AnimatePresence>
  );
}

function Celebration({ reveal, onClose }: { reveal: Reveal; onClose: () => void }) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const primary = useRef<HTMLButtonElement>(null);
  const crush = reveal.source === "CRUSH";
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setBurst(1), 820);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => primary.current?.focus(), 400);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  const d = reduce ? 0 : 1;
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-title"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#151116] px-6 text-[#FFF4EB]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-30" aria-hidden />
      <button
        onClick={onClose}
        className="tap pt-safe absolute top-3 right-4 rounded-full px-3 text-sm font-medium text-white/70 hover:text-white"
      >
        Skip
      </button>
      <div className="relative h-56 w-full max-w-xs" aria-hidden>
        <SparkBurst fire={burst} count={28} spread={170} />
        {/* two abstract halves converge into the six-point mark */}
        <svg viewBox="0 0 200 200" className="absolute inset-0 size-full">
          {[0, 1].map((half) => (
            <motion.g
              key={half}
              initial={reduce ? false : { x: half ? 90 : -90, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.8 * d, ease: [0.22, 1, 0.36, 1] }}
            >
              {[0, 1, 2].map((k) => {
                const i = half * 3 + k;
                return (
                  <rect
                    key={i}
                    x="91"
                    y="22"
                    width="18"
                    height="66"
                    rx="9"
                    fill={COLORS[k]}
                    transform={`rotate(${i * 60} 100 100)`}
                  />
                );
              })}
            </motion.g>
          ))}
          <motion.circle
            cx="100"
            cy="100"
            r="11"
            fill="#FFF4EB"
            style={{ transformBox: "fill-box", transformOrigin: "50% 50%" }}
            initial={reduce ? false : { scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.8 * d, type: "spring", stiffness: 260, damping: 16 }}
          />
        </svg>
      </div>
      <motion.div
        className="mt-2 flex items-center -space-x-4"
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.0 * d, duration: 0.4 }}
      >
        {[reveal.me, reveal.other].map((p, i) => (
          <motion.div
            key={i}
            initial={reduce ? false : { x: i ? 60 : -60, rotate: i ? 14 : -14 }}
            animate={{ x: 0, rotate: 0 }}
            transition={{ delay: 1.0 * d, type: "spring", stiffness: 260, damping: 18 }}
            className="size-20 overflow-hidden rounded-full bg-white/10 ring-4 ring-[#151116]"
          >
            {}
            {p.photoUrl ? <img src={p.photoUrl} alt="" className="size-full object-cover" /> : null}
          </motion.div>
        ))}
      </motion.div>
      <motion.div
        className="mt-6 text-center"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.15 * d, duration: 0.4 }}
      >
        <h2 id="reveal-title" className="display text-4xl leading-tight font-semibold">
          {crush ? "So, it wasn't just you." : "Some connections just click."}
        </h2>
        <p className="mt-2 text-white/70">
          {crush
            ? `You and ${reveal.other.displayName} had each other on your crush lists.`
            : `You and ${reveal.other.displayName} liked each other.`}
        </p>
      </motion.div>
      <motion.div
        className="pb-safe mt-10 grid w-full max-w-xs gap-3"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.3 * d }}
      >
        {reveal.conversationId ? (
          <Button
            ref={primary}
            size="lg"
            onClick={() => {
              onClose();
              router.push(`/chats/${reveal.conversationId}`);
            }}
          >
            Say hello
          </Button>
        ) : null}
        <Button
          size="lg"
          variant="ghost"
          className="text-white hover:bg-white/10"
          onClick={onClose}
        >
          Keep exploring
        </Button>
      </motion.div>
      <p className="sr-only" role="status">
        {crush ? "Mutual crush" : "New match"} with {reveal.other.displayName}
      </p>
    </motion.div>
  );
}
