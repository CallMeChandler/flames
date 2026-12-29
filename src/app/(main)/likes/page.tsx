"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { ProfileView } from "@/components/dating/profile-view";
import type { Placed, ProfileCard } from "@/components/dating/types";
import { StuckSticker } from "@/components/dating/stuck-sticker";
import { Tape } from "@/components/paper/tape";
import { PAPER_BG, paperFor, tiltFor } from "@/components/paper/paper";
import { Art, Sticker } from "@/components/paper/sticker";
import { cn } from "@/components/ui/cn";
import { CaretRight, EyeSlash } from "@phosphor-icons/react";

type Like = {
  id: string;
  comment: string | null;
  sticker: Placed | null;
  target:
    | { kind: "photo"; photoId: string; url: string | null }
    | { kind: "prompt"; question: string; answer: string };
  profile: ProfileCard;
};
type Req = {
  incoming: { id: string; message: string | null; profile: ProfileCard }[];
  outgoing: { id: string; profile: { displayName: string; photoUrl: string | null } }[];
};
type Me = { modes: { mode: string; enabled: boolean }[] };

export default function LikesPage() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const spark = me.data?.modes.some((m) => m.mode === "SPARK" && m.enabled);
  const circle = me.data?.modes.some((m) => m.mode === "CIRCLE" && m.enabled);
  const [tab, setTab] = useState<"likes" | "requests" | null>(null);
  const active = tab ?? (spark ? "likes" : "requests");
  return (
    <div>
      <PageHeader
        title={active === "likes" ? "Notes for you" : "Requests"}
        subtitle={
          active === "likes"
            ? "Someone stuck something on your page. Unfold a note to see who."
            : "People from Circle who want to be friends."
        }
      />
      {spark && circle ? (
        <div className="px-5 pb-5">
          <Segmented
            label="Inbox type"
            value={active}
            onChange={setTab}
            options={[
              { value: "likes", label: "Likes", tone: "spark" },
              { value: "requests", label: "Friends", tone: "circle" },
            ]}
          />
        </div>
      ) : null}
      {active === "likes" && spark ? (
        <>
          <div className="px-5 pb-3">
            <Link
              href="/crush"
              className="bg-night rounded-paper flex items-center gap-3 p-4 text-white transition-transform active:scale-[0.98]"
            >
              <EyeSlash size={26} weight="fill" className="text-chart-pink shrink-0" aria-hidden />
              <span className="flex-1">
                <span className="block font-semibold">Your crush list</span>
                <span className="block text-sm text-white/80">
                  Nobody is told unless it&apos;s mutual.
                </span>
              </span>
              <CaretRight size={20} weight="bold" aria-hidden />
            </Link>
          </div>
          <IncomingLikes />
        </>
      ) : circle ? (
        <FriendRequests />
      ) : (
        <EmptyState
          title="Nothing here yet"
          body="Turn on Spark or Circle in Settings to receive likes or friend requests."
        />
      )}
    </div>
  );
}

/** Notes opened since the app was loaded. In memory only: nothing about likes is stored. */
const opened = new Set<string>();

function IncomingLikes() {
  const q = useQuery({ queryKey: ["likes"], queryFn: () => api<{ items: Like[] }>("/api/likes") });
  const [open, setOpen] = useState<Like | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const qc = useQueryClient();
  async function respond(l: Like, action: "accept" | "dismiss") {
    setBusy(true);
    try {
      await api(`/api/likes/${l.id}/${action}`, { body: {} });
      setOpen(null);
      qc.invalidateQueries({ queryKey: ["likes"] });
      if (action === "accept") qc.invalidateQueries({ queryKey: ["reveals"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }
  if (q.isLoading)
    return (
      <div className="px-5">
        <LoadingList />
      </div>
    );
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.items.length)
    return (
      <EmptyState
        art={<Art name="letter" size={80} />}
        title="No notes yet"
        body="When someone puts a sticker on your photo or an answer, a folded note lands here."
      />
    );
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 px-5 pt-3 pb-6">
        <AnimatePresence>
          {q.data.items.map((l, i) => (
            <motion.li
              key={l.id}
              layout
              initial={{ opacity: 0, y: -50, rotate: i % 2 ? 14 : -14 }}
              animate={{ opacity: 1, y: 0, rotate: tiltFor(l.id, 3) }}
              transition={{
                delay: Math.min(i * 0.07, 0.42),
                type: "spring",
                stiffness: 260,
                damping: 17,
              }}
              exit={{ opacity: 0, scale: 0.85 }}
              whileTap={{ scale: 0.95 }}
            >
              <Chit
                l={l}
                seen={opened.has(l.id)}
                onOpen={() => {
                  opened.add(l.id);
                  setOpen(l);
                }}
                n={i + 1}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <Sheet
        open={!!open}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open ? `From ${open.profile.displayName}` : ""}
        description={open ? "This is what they stuck on your page." : undefined}
        footer={
          open ? (
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                size="lg"
                loading={busy}
                onClick={() => respond(open, "dismiss")}
              >
                Not for me
              </Button>
              <Button size="lg" loading={busy} onClick={() => respond(open, "accept")}>
                Match
              </Button>
            </div>
          ) : null
        }
      >
        {open ? (
          <div className="space-y-6">
            <Unfolded l={open} />
            <ProfileView p={open.profile} />
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

/** A folded note. Closed it only shows the sticker; once opened it shows who it's from. */
function Chit({ l, seen, onOpen, n }: { l: Like; seen: boolean; onOpen: () => void; n: number }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        // Unopened notes are named by what's printed on them.
        seen ? `Note from ${l.profile.displayName}, ${l.profile.age}` : undefined
      }
      className={cn(
        "on-paper shadow-lift relative block aspect-[5/6] w-full overflow-hidden rounded-[6px] text-left",
        PAPER_BG[paperFor(l.profile.userId)],
      )}
    >
      {seen && l.profile.photos[0] ? (
        <>
          <img
            src={l.profile.photos[0].url}
            alt=""
            className="absolute inset-2 h-[calc(100%-56px)] w-[calc(100%-16px)] rounded-[3px] object-cover"
          />
          <span className="hand absolute inset-x-3 bottom-2.5 truncate text-xl font-bold">
            {l.profile.displayName}, {l.profile.age}
          </span>
        </>
      ) : (
        <>
          {/* Fold lines: the paper is folded in three, then in half. */}
          <span
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_33%,rgb(20_26_60/0.16)_33.4%,rgb(255_255_255/0.28)_34.2%,transparent_40%,transparent_66%,rgb(20_26_60/0.16)_66.4%,rgb(255_255_255/0.28)_67.2%,transparent_73%)]"
          />
          <span className="hand absolute top-3 left-4 text-xl font-bold">For you</span>
          <span className="absolute inset-0 grid place-items-center pt-5">
            {l.sticker ? (
              <Sticker slug={l.sticker.slug} size={74} />
            ) : (
              <span className="die-cut">
                <Art name="letter" size={74} />
              </span>
            )}
          </span>
          <span className="absolute right-3 bottom-3 text-sm font-semibold">
            Unfold<span className="sr-only"> note {n}</span>
          </span>
        </>
      )}
    </button>
  );
}

/** Your own photo or answer with their sticker on it, and what they wrote. Opens in folds. */
function Unfolded({ l }: { l: Like }) {
  return (
    <div className="[perspective:900px]">
      <motion.div
        className={cn(
          "on-paper shadow-lift relative origin-top rounded-[6px] p-4 pt-6",
          PAPER_BG[paperFor(l.profile.userId)],
        )}
        initial={{ rotateX: -88, opacity: 0.4 }}
        animate={{ rotateX: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 130, damping: 15, delay: 0.12 }}
      >
        <Tape className="-top-3 left-1/2 -translate-x-1/2 -rotate-2" />
        <div className="relative mx-auto w-full max-w-[260px]">
          {l.target.kind === "photo" ? (
            l.target.url ? (
              <img
                src={l.target.url}
                alt="Your photo"
                className="aspect-[4/5] w-full rounded-[4px] border-8 border-white object-cover"
              />
            ) : (
              <p className="rounded-[4px] bg-white p-5">One of your photos</p>
            )
          ) : (
            <div className="rounded-[4px] bg-white p-4 pr-14">
              <p className="text-ink-2 text-sm font-semibold">{l.target.question}</p>
              <p className="hand text-pen mt-1 text-2xl leading-tight font-bold">
                {l.target.answer}
              </p>
            </div>
          )}
          {l.sticker ? <StuckSticker s={l.sticker} size={64} /> : null}
        </div>
        {l.comment ? (
          <p className="hand mt-5 text-center text-2xl leading-snug font-bold break-words">
            {l.comment}
          </p>
        ) : null}
      </motion.div>
    </div>
  );
}

function FriendRequests() {
  const q = useQuery({
    queryKey: ["friend-requests"],
    queryFn: () => api<Req>("/api/friends/requests"),
  });
  const toast = useToast();
  const qc = useQueryClient();
  async function act(id: string, action: "accept" | "decline" | "cancel") {
    try {
      await api(`/api/friends/requests/${id}/${action}`, { body: {} });
      qc.invalidateQueries({ queryKey: ["friend-requests"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      if (action === "accept") toast("You're now friends", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    }
  }
  if (q.isLoading)
    return (
      <div className="px-5">
        <LoadingList />
      </div>
    );
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  if (!d.incoming.length && !d.outgoing.length)
    return <EmptyState title="No requests" body="Friend requests from Circle show up here." />;
  return (
    <div className="space-y-6 px-5">
      {d.incoming.length ? (
        <ul className="space-y-3">
          {d.incoming.map((r) => (
            <li key={r.id} className="bg-surface shadow-soft rounded-paper p-4">
              <div className="flex items-center gap-3">
                {}
                {r.profile.photos[0] ? (
                  <img
                    src={r.profile.photos[0].url}
                    alt=""
                    className="size-14 rounded-2xl object-cover"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {r.profile.displayName}, {r.profile.age}
                  </p>
                  <p className="text-ink-2 truncate text-sm">
                    {r.message ??
                      r.profile.interests
                        .slice(0, 3)
                        .map((i) => i.label)
                        .join(", ")}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" onClick={() => act(r.id, "decline")}>
                  Decline
                </Button>
                <Button variant="circle" size="sm" onClick={() => act(r.id, "accept")}>
                  Accept
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {d.outgoing.length ? (
        <section>
          <h2 className="mb-2 font-semibold">Sent</h2>
          <ul className="space-y-2">
            {d.outgoing.map((r) => (
              <li
                key={r.id}
                className="bg-surface shadow-soft rounded-paper flex items-center justify-between py-1.5 pr-1.5 pl-4"
              >
                <span>{r.profile.displayName}</span>
                <Button variant="ghost" size="sm" onClick={() => act(r.id, "cancel")}>
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
