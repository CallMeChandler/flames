"use client";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  const p = q.data?.profile;
  if (!p) return null;
  return (
    <div className="px-5 pb-4">
      <button
        onClick={() => setOpen(true)}
        className="bg-ink text-bg shadow-soft flex w-full items-center gap-4 rounded-[22px] p-3 pr-5 text-left"
      >
        {}
        {p.photos[0] ? (
          <img src={p.photos[0].url} alt="" className="size-14 rounded-2xl object-cover" />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="text-peach block text-xs dark:text-[#95480a] font-semibold tracking-[0.14em] uppercase">
            Today&apos;s Daily Spark
          </span>
          <span className="display block truncate text-xl font-semibold">
            {p.displayName}, {p.age}
          </span>
        </span>
        <span aria-hidden>→</span>
      </button>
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

function Stack({ mode }: { mode: "SPARK" | "CIRCLE" }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<{ p: ProfileCard; t: LikeTarget } | null>(null);
  const [requestFor, setRequestFor] = useState<ProfileCard | null>(null);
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
  useEffect(() => {
    if (queue.length <= 2 && q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
  }, [queue.length, q]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [current?.userId]);
  const advance = (id: string) => setDone((s) => new Set(s).add(id));

  async function pass(id: string) {
    advance(id);
    api("/api/passes", { body: { targetId: id, mode } }).catch(() =>
      toast("Couldn't save that — it may show again.", "error"),
    );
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
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={current.userId}
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, x: -60, rotate: -2 }}
          transition={{ type: "spring", stiffness: 300, damping: 32 }}
        >
          <ProfileView
            p={current}
            tone={mode === "SPARK" ? "spark" : "circle"}
            onLike={mode === "SPARK" ? (t) => setTarget({ p: current, t }) : undefined}
            menu={
              <ProfileMenu
                userId={current.userId}
                name={current.displayName}
                mode={mode}
                onRemoved={() => advance(current.userId)}
              />
            }
          />
        </motion.div>
      </AnimatePresence>
      <div className="pointer-events-none sticky bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 mt-4 flex justify-between px-2">
        <IconButton
          label={`Pass on ${current.displayName}`}
          tone="raised"
          className="pointer-events-auto size-16 text-2xl"
          onClick={() => pass(current.userId)}
        >
          ✕
        </IconButton>
        {mode === "CIRCLE" ? (
          <Button
            variant="circle"
            size="lg"
            className="shadow-lift pointer-events-auto"
            onClick={() => setRequestFor(current)}
          >
            Add friend
          </Button>
        ) : null}
      </div>
      <LikeComposer target={target} onClose={() => setTarget(null)} onSent={(id) => advance(id)} />
      <FriendComposer
        person={requestFor}
        onClose={() => setRequestFor(null)}
        onSent={(id) => advance(id)}
      />
    </div>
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
