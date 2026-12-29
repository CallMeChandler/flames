"use client";
import {
  Asterisk,
  CirclesThree,
  EyeSlash,
  UserPlus,
  Users,
  type Icon,
} from "@phosphor-icons/react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/client/api";
import { Segmented } from "@/components/ui/segmented";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { Field, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { Art } from "@/components/paper/sticker";
import type { StickerSlug } from "@/lib/validation/domain";
import { BookPage, type PageHandle } from "./page-turn";
import { ProfileView } from "./profile-view";
import { ProfileMenu } from "./profile-menu";
import { FlipBack, PageCorner, StickerTray, type Draft } from "./sticker-tray";
import { targetKey, type LikeTarget, type ProfileCard } from "./types";

type Me = { modes: { mode: string; enabled: boolean; paused: boolean }[] };
type Page = { items: ProfileCard[]; nextCursor: string | null };
type Mode = "SPARK" | "CIRCLE";

export function DiscoverView() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const enabled = (m: string) =>
    me.data?.modes.some((x) => x.mode === m && x.enabled && !x.paused) ?? false;
  const available = (["SPARK", "CIRCLE"] as const).filter(enabled);
  const [mode, setMode] = useState<Mode | null>(null);
  const active = mode && available.includes(mode) ? mode : (available[0] ?? null);

  if (me.isLoading) return <DiscoverSkeleton />;
  if (!active)
    return (
      <EmptyState
        title="Your book is closed"
        body="Turn on Spark or Circle in Settings to meet people. Hangouts works on its own."
        action={
          <Link href="/settings" className={buttonClass("primary")}>
            Open settings
          </Link>
        }
      />
    );
  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-3">
        <h1 className="display text-[2.5rem] leading-none">
          {active === "SPARK" ? "Spark" : "Circle"}
        </h1>
        {available.length > 1 ? (
          <Segmented
            label="Discovery mode"
            value={active}
            onChange={setMode}
            options={[
              { value: "SPARK", label: "Dating", tone: "spark" },
              { value: "CIRCLE", label: "Friends", tone: "circle" },
            ]}
          />
        ) : null}
      </div>
      <nav aria-label="More in this mode" className="mb-4 flex gap-2 px-5">
        {active === "SPARK" ? (
          <>
            <SideLink href="/crush" icon={EyeSlash} label="Crush list" />
            <SideLink href="/game" icon={Asterisk} label="Play FLAMES" />
          </>
        ) : (
          <>
            <SideLink href="/friends" icon={Users} label="My friends" />
            <SideLink href="/circles" icon={CirclesThree} label="Interest circles" />
          </>
        )}
      </nav>
      <Book key={active} mode={active} />
    </div>
  );
}

function SideLink({ href, icon: I, label }: { href: string; icon: Icon; label: string }) {
  return (
    <Link href={href} className={buttonClass("secondary", "sm")}>
      <I size={18} weight="bold" aria-hidden />
      {label}
    </Link>
  );
}

/**
 * The book of people. The next sheet is always mounted underneath, so turning a page reveals a
 * person who's already there. A sticker sends a like; turning the page moves on without one.
 */
function Book({ mode }: { mode: Mode }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [done, setDone] = useState<Set<string>>(new Set());
  /** Someone brought to the front: today's pick, or a page that was turned back. */
  const [front, setFront] = useState<{ p: ProfileCard; back: boolean } | null>(null);
  const [last, setLast] = useState<ProfileCard | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [photoAt, setPhotoAt] = useState<{ id: string; i: number } | null>(null);
  const [requestFor, setRequestFor] = useState<ProfileCard | null>(null);
  const [busy, setBusy] = useState(false);
  const page = useRef<PageHandle | null>(null);
  const turning = useRef(false);
  const onHandle = useCallback((h: PageHandle) => (page.current = h), []);

  const q = useInfiniteQuery({
    queryKey: ["discover", mode],
    queryFn: ({ pageParam }) =>
      api<Page>(
        `/api/discover?mode=${mode}${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ""}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (l) => l.nextCursor,
    // The order of the book shouldn't change while someone is reading it.
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    gcTime: 0, // leaving and coming back starts from a fresh, already-filtered list
  });
  const daily = useQuery({
    queryKey: ["daily-spark"],
    queryFn: () => api<{ profile: ProfileCard | null }>("/api/daily-spark"),
    enabled: mode === "SPARK",
  });
  const queue = useMemo(() => {
    const rest = (q.data?.pages.flatMap((x) => x.items) ?? []).filter(
      (p) => !done.has(p.userId) && p.userId !== front?.p.userId,
    );
    return front ? [front.p, ...rest] : rest;
  }, [q.data, done, front]);
  const current = queue[0];
  useEffect(() => {
    if (queue.length <= 2 && q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage();
  }, [queue.length, q]);

  const remove = (id: string) => {
    setDone((s) => new Set(s).add(id));
    setFront((f) => (f?.p.userId === id ? null : f));
    setDraft(null);
    window.scrollTo({ top: 0 });
  };

  /** Turns the sheet over, then drops it from the pile. */
  async function turnPage(p: ProfileCard, velocity = 0) {
    if (turning.current) return false;
    turning.current = true;
    await page.current?.finish(velocity);
    remove(p.userId);
    turning.current = false;
    return true;
  }
  async function skip(p: ProfileCard, velocity = 0) {
    if (!(await turnPage(p, velocity))) return;
    setLast(p);
    api("/api/passes", { body: { targetId: p.userId, mode } }).catch(() =>
      toast("That didn't save, so you may see them again.", "error"),
    );
  }
  async function flipBack() {
    if (!last || turning.current) return;
    const p = last;
    setLast(null);
    setDone((s) => {
      const n = new Set(s);
      n.delete(p.userId);
      return n;
    });
    setDraft(null);
    setFront({ p, back: true });
    window.scrollTo({ top: 0 });
    api("/api/passes", { method: "DELETE", body: { targetId: p.userId, mode } }).catch(() => {});
  }

  const photoIndex = photoAt && photoAt.id === current?.userId ? photoAt.i : 0;

  /** Stuck without dragging: lands on the given spot, or the photo that's showing. */
  function stickOn(slug: StickerSlug, target?: LikeTarget) {
    if (!current) return;
    const photo = current.photos[Math.min(photoIndex, current.photos.length - 1)];
    const to = target ?? draft?.target ?? (photo ? { kind: "photo" as const, id: photo.id } : null);
    if (!to) return;
    const keep = draft && targetKey(draft.target) === targetKey(to) ? draft.sticker : null;
    setDraft({
      target: to,
      sticker: {
        slug,
        x: keep?.x ?? (to.kind === "photo" ? 70 : 82),
        y: keep?.y ?? (to.kind === "photo" ? 34 : 12),
      },
    });
  }

  async function send(note: string) {
    if (!current || !draft) return;
    const p = current;
    setBusy(true);
    try {
      const r = await api<{ status: string }>("/api/likes", {
        body: {
          recipientId: p.userId,
          ...(draft.target.kind === "photo"
            ? { targetPhotoId: draft.target.id }
            : { targetPromptAnswerId: draft.target.id }),
          comment: note || undefined,
          sticker: draft.sticker,
        },
      });
      if (r.status === "matched") qc.invalidateQueries({ queryKey: ["reveals"] });
      else toast(`Sent to ${p.displayName}`, "success");
      setLast(null);
      await turnPage(p);
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't send. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  // Wait for both, so today's pick can't push the page down while someone is aiming a sticker.
  if (q.isLoading || daily.isLoading) return <DiscoverSkeleton />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!current)
    return (
      <div>
        <EmptyState
          title="That's everyone"
          body={
            mode === "SPARK"
              ? "You've read the whole book. New people join all the time, or you can widen who you see in Settings."
              : "You've met everyone here for now. An interest circle is a good next stop."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {last ? (
                <Button variant="secondary" onClick={flipBack}>
                  Go back to {last.displayName}
                </Button>
              ) : null}
              <Button
                onClick={() => {
                  setDone(new Set());
                  setLast(null);
                  void qc.resetQueries({ queryKey: ["discover", mode] });
                }}
              >
                Check again
              </Button>
            </div>
          }
        />
      </div>
    );

  return (
    <div className="px-3">
      {mode === "SPARK" ? (
        <TodaysPick
          p={daily.data?.profile ?? null}
          hidden={(id) => done.has(id) || current.userId === id}
          onOpen={(p) => {
            setDraft(null);
            setFront({ p, back: true });
          }}
        />
      ) : null}
      <div className="relative overflow-x-clip pb-[150px]">
        <AnimatePresence>
          {last && !draft ? (
            <motion.div
              key={last.userId}
              className="absolute top-3 left-3 z-20"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
            >
              <FlipBack name={last.displayName} onClick={flipBack} />
            </motion.div>
          ) : null}
        </AnimatePresence>
        {queue.slice(0, 2).map((p, i) => (
          <BookPage
            key={p.userId}
            current={i === 0}
            arriving={i === 0 && front?.back && front.p.userId === p.userId}
            onHandle={onHandle}
          >
            <ProfileView
              p={p}
              photoIndex={i === 0 ? photoIndex : 0}
              onPhotoIndex={(n) => {
                setPhotoAt({ id: p.userId, i: n });
                if (draft?.target.kind === "photo") setDraft(null);
              }}
              placed={
                i === 0 && draft
                  ? { target: targetKey(draft.target), sticker: draft.sticker }
                  : null
              }
              over={i === 0 ? over : null}
              onStick={
                mode === "SPARK" ? (t) => stickOn(draft?.sticker.slug ?? "cute", t) : undefined
              }
              menu={
                <ProfileMenu
                  userId={p.userId}
                  name={p.displayName}
                  mode={mode}
                  onRemoved={() => {
                    setLast(null);
                    remove(p.userId);
                  }}
                />
              }
            />
          </BookPage>
        ))}
      </div>

      {/* In a portal so the page-enter transform can't unpin it from the screen. */}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-lg px-2 md:max-w-xl">
          <div className="bg-surface shadow-lift pointer-events-auto flex items-start gap-2 rounded-[22px] p-2 pb-5">
            {mode === "SPARK" ? (
              <StickerTray
                key={current.userId}
                draft={draft}
                name={current.displayName}
                busy={busy}
                onOver={setOver}
                onDrop={setDraft}
                onPick={(slug) => stickOn(slug)}
                onPeel={() => setDraft(null)}
                onSend={send}
              />
            ) : (
              <div className="flex-1 self-center px-1">
                <Button variant="circle" size="lg" block onClick={() => setRequestFor(current)}>
                  <UserPlus size={22} weight="bold" aria-hidden />
                  Add friend
                </Button>
              </div>
            )}
            {!draft ? (
              <PageCorner
                label={`Next page, after ${current.displayName}`}
                onTurn={() => skip(current)}
                onPull={(t) => !turning.current && page.current?.turn.set(t)}
                onRelease={(t, v) => {
                  if (t > 0.32 || v > 1.6) void skip(current, Math.max(0, v));
                  else page.current?.settle();
                }}
              />
            ) : null}
          </div>
        </div>,
        document.body,
      )}

      <FriendComposer
        person={requestFor}
        onClose={() => setRequestFor(null)}
        onSent={() => {
          setLast(null);
          void turnPage(current);
        }}
      />
    </div>
  );
}

/** One suggestion a day, folded up and clipped to the top of the book. */
function TodaysPick({
  p,
  hidden,
  onOpen,
}: {
  p: ProfileCard | null;
  hidden: (id: string) => boolean;
  onOpen: (p: ProfileCard) => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {p && !hidden(p.userId) ? (
        <motion.div
          key={p.userId}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.25 }}
          className="overflow-hidden px-2"
        >
          <button
            type="button"
            onClick={() => onOpen(p)}
            className="on-paper bg-chart-yellow shadow-soft mt-1 mb-4 flex w-full items-center gap-3 rounded-[6px] py-2.5 pr-4 pl-3 text-left transition-transform duration-150 hover:-rotate-1 active:scale-[0.98]"
          >
            <Art name="clip" size={34} className="-mt-5" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Someone was picked for you today</span>
              <span className="text-ink-2 block text-sm">
                Based on what you both wrote. A new one comes tomorrow.
              </span>
            </span>
            <span className="hand text-pen text-xl font-bold">Open</span>
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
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
      description="This is only about being friends. It never hints at anything romantic."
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
      <span className="sr-only">Loading people…</span>
      <Skeleton className="rounded-paper aspect-[3/4] w-full" />
    </div>
  );
}
