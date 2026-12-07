"use client";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Aura } from "@/components/motion/aura";
import { Mark } from "@/components/brand/mark";
import { cn } from "@/components/ui/cn";
import { api } from "@/lib/client/api";
import { Segmented } from "@/components/ui/segmented";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { Field, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { LIKE_COMMENT_MAX } from "@/lib/validation/domain";
import { ProfileView } from "./profile-view";
import { ProfileMenu } from "./profile-menu";
import type { LikeTarget, ProfileCard } from "./types";

type Me = { modes: { mode: string; enabled: boolean; paused: boolean }[] };
type Page = { items: ProfileCard[]; nextCursor: string | null };

export function DiscoverView() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const enabled = (m: string) =>
    me.data?.modes.some((x) => x.mode === m && x.enabled && !x.paused) ?? false;
  const available = (["SPARK", "CIRCLE"] as const).filter(enabled);
  const [mode, setMode] = useState<"SPARK" | "CIRCLE" | null>(null);
  const active = mode && available.includes(mode) ? mode : (available[0] ?? null);

  if (me.isLoading) return <DiscoverSkeleton />;
  if (!active)
    return (
      <EmptyState
        title="Discovery is off"
        body="Turn on Spark or Circle in Settings to discover people. Hangouts works on its own."
        action={
          <Link
            href="/settings"
            className="bg-ink text-bg inline-flex h-11 items-center rounded-2xl px-5 font-medium"
          >
            Open settings
          </Link>
        }
      />
    );
  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-4">
        <h1 className="display text-[2rem] font-semibold">
          {active === "SPARK" ? "Spark" : "Circle"}
        </h1>
        {available.length > 1 ? (
          <Segmented
            label="Discovery mode"
            value={active}
            onChange={setMode}
            options={[
              { value: "SPARK", label: "Spark", tone: "spark" },
              { value: "CIRCLE", label: "Circle", tone: "circle" },
            ]}
          />
        ) : null}
      </div>
      {active === "SPARK" ? (
        <div className="mb-4 flex gap-2 px-5">
          <Link
            href="/crush"
            className="tap bg-surface ring-line hover:bg-surface-2 inline-flex items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1"
          >
            <span aria-hidden>✻</span> Crush list
          </Link>
          <Link
            href="/game"
            className="tap bg-surface ring-line hover:bg-surface-2 inline-flex items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1"
          >
            FLAMES game
          </Link>
        </div>
      ) : (
        <div className="mb-4 flex gap-2 px-5">
          <Link
            href="/friends"
            className="tap bg-surface ring-line hover:bg-surface-2 inline-flex items-center rounded-full px-4 text-sm font-semibold ring-1"
          >
            Friends
          </Link>
          <Link
            href="/circles"
            className="tap bg-surface ring-line hover:bg-surface-2 inline-flex items-center rounded-full px-4 text-sm font-semibold ring-1"
          >
            Interest circles
          </Link>
        </div>
      )}
      {active === "SPARK" ? <DailySpark /> : null}
      <Stack key={active} mode={active} />
    </div>
  );
}

function DailySpark() {
  const q = useQuery({
    queryKey: ["daily-spark"],
    queryFn: () => api<{ profile: ProfileCard | null }>("/api/daily-spark"),
  });
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const p = q.data?.profile;
  if (!p) return null;
  return (
    <div className="px-5 pb-4">
      <motion.button
        onClick={() => setOpen(true)}
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.98 }}
        className="bg-ink text-bg shadow-lift relative flex w-full items-center gap-4 overflow-hidden rounded-[24px] p-3 pr-5 text-left"
      >
        <Aura seed={p.userId} intensity={0.45} />
        <span className="pulse-ring relative size-14 shrink-0 rounded-2xl">
          {p.photos[0] ? (
            <img src={p.photos[0].url} alt="" className="size-14 rounded-2xl object-cover" />
          ) : null}
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="text-peach block text-xs font-semibold tracking-[0.14em] uppercase dark:text-[#95480a]">
            Today&apos;s Daily Spark
          </span>
          <span className="display block truncate text-xl font-semibold">
            {p.displayName}, {p.age}
          </span>
        </span>
        <motion.span
          aria-hidden
          className="relative"
          animate={reduce ? undefined : { x: [0, 4, 0] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
        >
          →
        </motion.span>
      </motion.button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Daily Spark"
        description="One thoughtful suggestion a day, based on what you've shared. Not a compatibility guarantee."
      >
        <ProfileView p={p} />
      </Sheet>
    </div>
  );
}

const SWIPE = 110;

function Stack({ mode }: { mode: "SPARK" | "CIRCLE" }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<{ p: ProfileCard; t: LikeTarget } | null>(null);
  const [requestFor, setRequestFor] = useState<ProfileCard | null>(null);
  const [exitDir, setExitDir] = useState<1 | -1>(-1);
  const [photoAt, setPhotoAt] = useState<{ id: string; i: number } | null>(null);
  const drag = useMotionValue(0);
  const q = useInfiniteQuery({
    queryKey: ["discover", mode],
    queryFn: ({ pageParam }) =>
      api<Page>(
        `/api/discover?mode=${mode}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const queue = useMemo(
    () => (q.data?.pages.flatMap((p) => p.items) ?? []).filter((p) => !done.has(p.userId)),
    [q.data, done],
  );
  const current = queue[0];
  const next = queue[1];
  // Photo position belongs to the person on top; a new card starts at their first photo.
  const photo = photoAt && photoAt.id === current?.userId ? photoAt.i : 0;
  const setPhoto = (i: number) => current && setPhotoAt({ id: current.userId, i });
  useEffect(() => {
    if (queue.length <= 2 && q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
  }, [queue.length, q]);
  useEffect(() => {
    drag.set(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [current?.userId, drag]);
  const advance = (id: string, dir: 1 | -1 = -1) => {
    setExitDir(dir);
    setDone((s) => new Set(s).add(id));
  };

  async function pass(id: string) {
    advance(id, -1);
    api("/api/passes", { body: { targetId: id, mode } }).catch(() =>
      toast("Couldn't save that — it may show again.", "error"),
    );
  }

  async function quickLike(p: ProfileCard, t: LikeTarget) {
    try {
      const r = await api<{ status: string }>("/api/likes", {
        body: {
          recipientId: p.userId,
          ...(t.kind === "photo" ? { targetPhotoId: t.id } : { targetPromptAnswerId: t.id }),
        },
      });
      setTimeout(() => advance(p.userId, 1), 420);
      if (r.status === "matched") qc.invalidateQueries({ queryKey: ["reveals"] });
      else toast(`Spark sent to ${p.displayName}`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send", "error");
    }
  }

  function swipeRight(p: ProfileCard) {
    if (mode === "CIRCLE") return setRequestFor(p);
    const ph = p.photos[Math.min(photo, p.photos.length - 1)];
    if (ph) setTarget({ p, t: { kind: "photo", id: ph.id, url: ph.url } });
  }

  if (q.isLoading) return <DiscoverSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!current)
    return (
      <EmptyState
        title="You're all caught up"
        body={
          mode === "SPARK"
            ? "No one new right now. Check back later, or widen your preferences."
            : "No new people right now. Try joining an interest circle."
        }
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setDone(new Set());
              qc.invalidateQueries({ queryKey: ["discover", mode] });
            }}
          >
            Refresh
          </Button>
        }
      />
    );

  return (
    <div className="px-3">
      <div className="relative">
        {next ? <Peek p={next} drag={drag} /> : null}
        <AnimatePresence mode="popLayout" initial={false} custom={exitDir}>
          <DeckCard
            key={current.userId}
            drag={drag}
            tone={mode === "SPARK" ? "spark" : "circle"}
            onPass={() => pass(current.userId)}
            onRight={() => swipeRight(current)}
          >
            <ProfileView
              p={current}
              hero="deck"
              tone={mode === "SPARK" ? "spark" : "circle"}
              photoIndex={photo}
              onPhotoIndex={setPhoto}
              onLike={mode === "SPARK" ? (t) => setTarget({ p: current, t }) : undefined}
              onQuickLike={mode === "SPARK" ? (t) => quickLike(current, t) : undefined}
              menu={
                <ProfileMenu
                  userId={current.userId}
                  name={current.displayName}
                  mode={mode}
                  onRemoved={() => advance(current.userId)}
                />
              }
            />
          </DeckCard>
        </AnimatePresence>
      </div>
      <div className="pointer-events-none sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 mt-4 flex items-center justify-between px-2">
        <motion.div whileTap={{ scale: 0.88, rotate: -12 }} className="pointer-events-auto">
          <IconButton
            label={`Pass on ${current.displayName}`}
            tone="raised"
            className="size-16 text-2xl"
            onClick={() => pass(current.userId)}
          >
            ✕
          </IconButton>
        </motion.div>
        <p className="text-ink-3 bg-bg/70 hidden rounded-full px-3 py-1 text-xs backdrop-blur sm:block">
          Drag the card · ← pass · → {mode === "SPARK" ? "like" : "add friend"}
        </p>
        {mode === "CIRCLE" ? (
          <Button
            variant="circle"
            size="lg"
            className="shadow-lift pointer-events-auto"
            onClick={() => setRequestFor(current)}
          >
            Add friend
          </Button>
        ) : (
          <span className="size-16" aria-hidden />
        )}
      </div>
      <LikeComposer
        target={target}
        onClose={() => setTarget(null)}
        onSent={(id) => advance(id, 1)}
      />
      <FriendComposer
        person={requestFor}
        onClose={() => setRequestFor(null)}
        onSent={(id) => advance(id, 1)}
      />
    </div>
  );
}

/**
 * The draggable top card. Flick left to pass, right to like (Spark) or add (Circle). The card
 * tilts with the drag and the edge glows to show what letting go will do. Buttons do the same.
 */
function DeckCard({
  children,
  drag,
  tone,
  onPass,
  onRight,
}: {
  children: ReactNode;
  drag: MotionValue<number>;
  tone: "spark" | "circle";
  onPass: () => void;
  onRight: () => void;
}) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-320, 320], [-9, 9]);
  const passGlow = useTransform(x, [-SWIPE, -24], [1, 0]);
  const likeGlow = useTransform(x, [24, SWIPE], [0, 1]);
  const markSpin = useTransform(x, [0, SWIPE], [-90, 0]);
  const dragged = useRef(false);
  useMotionValueEvent(x, "change", (v) => drag.set(v));
  return (
    <motion.div
      custom={1}
      variants={{
        exit: (dir: 1 | -1) =>
          reduce
            ? { opacity: 0, transition: { duration: 0.15 } }
            : {
                x: dir * 520,
                rotate: dir * 22,
                opacity: 0,
                transition: { duration: 0.42, ease: [0.4, 0, 0.6, 1] },
              },
      }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.96 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { type: "spring", stiffness: 300, damping: 30 },
      }}
      exit="exit"
      style={{ x, rotate, touchAction: "pan-y" }}
      drag={reduce ? false : "x"}
      dragDirectionLock
      dragSnapToOrigin
      dragElastic={0.9}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDragEnd={(_, info) => {
        setTimeout(() => (dragged.current = false), 0);
        const power = info.offset.x + info.velocity.x * 0.18;
        if (power < -SWIPE) onPass();
        else if (power > SWIPE) onRight();
      }}
      onClickCapture={(e) => {
        if (dragged.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      className="relative z-10 origin-[50%_90%] will-change-transform"
    >
      {children}
      {/* drag feedback, over the photo */}
      <motion.div
        aria-hidden
        style={{ opacity: passGlow }}
        className="pointer-events-none absolute inset-x-0 top-0 z-20 aspect-[4/5] rounded-[30px] bg-[linear-gradient(90deg,rgba(21,17,22,.55),transparent_60%)]"
      >
        <span className="display absolute top-10 left-6 -rotate-6 rounded-2xl border-2 border-white/90 px-4 py-1.5 text-2xl font-semibold text-white">
          Not now
        </span>
      </motion.div>
      <motion.div
        aria-hidden
        style={{ opacity: likeGlow }}
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-20 aspect-[4/5] rounded-[30px]",
          tone === "spark"
            ? "bg-[linear-gradient(270deg,rgba(255,65,108,.55),transparent_60%)]"
            : "bg-[linear-gradient(270deg,rgba(167,139,250,.6),transparent_60%)]",
        )}
      >
        <motion.span className="absolute top-8 right-6 block" style={{ rotate: markSpin }}>
          <Mark size={64} variant="inverse" title="" />
        </motion.span>
      </motion.div>
    </motion.div>
  );
}

/** The next person's photo waiting behind the top card; it grows as you drag. */
function Peek({ p, drag }: { p: ProfileCard; drag: MotionValue<number> }) {
  const scale = useTransform(drag, (v) => 0.92 + Math.min(Math.abs(v) / 260, 1) * 0.08);
  const y = useTransform(drag, (v) => 18 - Math.min(Math.abs(v) / 260, 1) * 18);
  const opacity = useTransform(drag, (v) => 0.55 + Math.min(Math.abs(v) / 260, 1) * 0.45);
  const photo = p.photos[0];
  return (
    <motion.div
      aria-hidden
      style={{ scale, y, opacity }}
      className="bg-surface-2 shadow-soft absolute inset-x-0 top-0 aspect-[4/5] overflow-hidden rounded-[30px]"
    >
      {photo ? <img src={photo.url} alt="" className="size-full object-cover" /> : null}
    </motion.div>
  );
}

function LikeComposer({
  target,
  onClose,
  onSent,
}: {
  target: { p: ProfileCard; t: LikeTarget } | null;
  onClose: () => void;
  onSent: (id: string) => void;
}) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const qc = useQueryClient();
  async function send() {
    if (!target) return;
    setBusy(true);
    try {
      const r = await api<{ status: string }>("/api/likes", {
        body: {
          recipientId: target.p.userId,
          ...(target.t.kind === "photo"
            ? { targetPhotoId: target.t.id }
            : { targetPromptAnswerId: target.t.id }),
          comment: comment.trim() || undefined,
        },
      });
      onSent(target.p.userId);
      onClose();
      setComment("");
      if (r.status === "matched") qc.invalidateQueries({ queryKey: ["reveals"] });
      else toast(`Like sent to ${target.p.displayName}`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open={!!target}
      onOpenChange={(o) => !o && onClose()}
      title={target ? `Like ${target.p.displayName}` : ""}
      description="Add a comment to stand out (optional)."
    >
      {target ? (
        <div className="space-y-4">
          {target.t.kind === "photo" ? (
            <img src={target.t.url} alt="" className="mx-auto max-h-56 rounded-2xl object-cover" />
          ) : (
            <div className="bg-surface ring-line rounded-2xl p-4 ring-1">
              <p className="text-ink-2 text-sm">{target.t.question}</p>
              <p className="display mt-1 text-xl">{target.t.answer}</p>
            </div>
          )}
          <Field label="Comment" hint={`${comment.length}/${LIKE_COMMENT_MAX}`}>
            {(p) => (
              <Textarea
                {...p}
                value={comment}
                maxLength={LIKE_COMMENT_MAX}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Say something specific…"
              />
            )}
          </Field>
          <Button block size="lg" loading={busy} onClick={send}>
            Send like
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}

function FriendComposer({
  person,
  onClose,
  onSent,
}: {
  person: ProfileCard | null;
  onClose: () => void;
  onSent: (id: string) => void;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function send() {
    if (!person) return;
    setBusy(true);
    try {
      const r = await api<{ status: string }>("/api/friends/requests", {
        body: { recipientId: person.userId, message: message.trim() || undefined },
      });
      toast(
        r.status === "friends"
          ? `You and ${person.displayName} are now friends`
          : "Friend request sent",
        "success",
      );
      onSent(person.userId);
      onClose();
      setMessage("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open={!!person}
      onOpenChange={(o) => !o && onClose()}
      title={person ? `Add ${person.displayName} as a friend` : ""}
      description="Friend requests are platonic — they never signal romantic interest."
    >
      <div className="space-y-4">
        <Field label="Message (optional)">
          {(p) => (
            <Textarea
              {...p}
              value={message}
              maxLength={200}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="We both love board games…"
            />
          )}
        </Field>
        <Button variant="circle" block size="lg" loading={busy} onClick={send}>
          Send request
        </Button>
      </div>
    </Sheet>
  );
}

function DiscoverSkeleton() {
  return (
    <div role="status" className="space-y-3 px-3 pt-4">
      <span className="sr-only">Loading profiles…</span>
      <Skeleton className="aspect-[4/5] w-full rounded-[26px]" />
      <Skeleton className="h-32 w-full rounded-[26px]" />
    </div>
  );
}
