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
import type { ProfileCard } from "@/components/dating/types";

type Like = {
  id: string;
  comment: string | null;
  target: { kind: "photo"; photoId: string } | { kind: "prompt"; question: string; answer: string };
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
        title={active === "likes" ? "Likes you" : "Friend requests"}
        subtitle={
          active === "likes"
            ? "Only you can see who liked you."
            : "Platonic connections from Circle."
        }
        right={
          spark && circle ? (
            <Segmented
              label="Inbox type"
              value={active}
              onChange={setTab}
              options={[
                { value: "likes", label: "Likes", tone: "spark" },
                { value: "requests", label: "Friends", tone: "circle" },
              ]}
            />
          ) : null
        }
      />
      {active === "likes" && spark ? (
        <>
          <div className="px-5 pb-3">
            <Link
              href="/crush"
              className="bg-surface ring-line flex items-center justify-between rounded-[22px] p-4 ring-1"
            >
              <span>
                <span className="block font-semibold">Your crush list</span>
                <span className="text-ink-2 block text-sm">
                  Private. Nobody is told unless it&apos;s mutual.
                </span>
              </span>
              <span aria-hidden className="text-coral-ink text-2xl">
                ✻
              </span>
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
        title="No likes yet"
        body="When someone likes a photo or prompt of yours, they'll appear here."
      />
    );
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 px-5">
        <AnimatePresence>
          {q.data.items.map((l, i) => (
            <motion.li
              key={l.id}
              layout
              initial={{ opacity: 0, y: 24, rotate: i % 2 ? 3 : -3, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
              transition={{
                delay: Math.min(i * 0.06, 0.4),
                type: "spring",
                stiffness: 300,
                damping: 24,
              }}
              exit={{ opacity: 0, scale: 0.9 }}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.97 }}
            >
              <button
                onClick={() => setOpen(l)}
                className="bg-surface ring-line shadow-soft relative w-full overflow-hidden rounded-[22px] text-left ring-1"
              >
                <span
                  aria-hidden
                  className="bg-coral-fill text-on-accent shadow-lift pulse-ring absolute top-2.5 right-2.5 z-10 grid size-8 place-items-center rounded-full text-sm"
                >
                  ✻
                </span>
                {}
                {l.profile.photos[0] ? (
                  <img
                    src={l.profile.photos[0].url}
                    alt=""
                    className="aspect-[4/5] w-full object-cover"
                  />
                ) : null}
                <div className="p-3">
                  <p className="font-semibold">
                    {l.profile.displayName}, {l.profile.age}
                  </p>
                  <p className="text-ink-2 mt-0.5 line-clamp-2 text-sm">
                    {l.comment
                      ? `“${l.comment}”`
                      : l.target.kind === "prompt"
                        ? `Liked: ${l.target.question}`
                        : "Liked your photo"}
                  </p>
                </div>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <Sheet
        open={!!open}
        onOpenChange={(o) => !o && setOpen(null)}
        title={open ? `${open.profile.displayName} likes you` : ""}
        description={open?.comment ? `“${open.comment}”` : undefined}
      >
        {open ? (
          <div className="space-y-4">
            <ProfileView p={open.profile} />
            <div className="pb-safe bg-bg sticky bottom-0 grid grid-cols-2 gap-3 pt-3">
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
          </div>
        ) : null}
      </Sheet>
    </>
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
            <li key={r.id} className="bg-surface ring-line rounded-[22px] p-4 ring-1">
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
                        .join(" · ")}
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
          <h2 className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase">
            Sent
          </h2>
          <ul className="space-y-2">
            {d.outgoing.map((r) => (
              <li
                key={r.id}
                className="bg-surface ring-line flex items-center justify-between rounded-2xl px-4 py-2 ring-1"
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
