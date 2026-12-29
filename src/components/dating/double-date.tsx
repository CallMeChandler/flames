"use client";
import { useConfirm } from "@/components/ui/confirm";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";

type Mini = { userId: string; displayName: string; photoUrl: string | null };

/** Organizer flow, opened from a dating chat: pick a friend (and optionally a spot). */
export function PlanDoubleDate({
  open,
  onOpenChange,
  matchId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  matchId: string;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useQuery({
    queryKey: ["friends"],
    queryFn: () => api<{ items: { id: string; profile: Mini }[] }>("/api/friends"),
    enabled: open,
  });
  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<{ hotspots: { id: string; name: string }[] }>("/api/catalog"),
    enabled: open,
  });
  const [friendshipId, setFriendshipId] = useState<string | null>(null);
  const [hotspotId, setHotspotId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!friendshipId) return;
    setBusy(true);
    try {
      await api("/api/double-dates", {
        body: { matchId, friendshipId, hotspotId: hotspotId || null, note: note || null },
      });
      toast("Invite sent to your friend", "success");
      qc.invalidateQueries({ queryKey: ["double-dates"] });
      onOpenChange(false);
      setFriendshipId(null);
      setNote("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't send", "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Plan a double date"
      description="Invite a friend to bring one of their matches. Your date and theirs are only asked once your friend says yes, and nobody sees the other pair until all four of you agree."
    >
      {friends.isLoading ? (
        <LoadingList rows={2} />
      ) : friends.error ? (
        <ErrorState error={friends.error} />
      ) : !friends.data?.items.length ? (
        <EmptyState
          title="Add a friend first"
          body="Double dates are planned with a Circle friend. Find friends from Friends in Discover."
        />
      ) : (
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Which friend?</legend>
            <ul className="space-y-2">
              {friends.data.items.map((f) => (
                <li key={f.id}>
                  <label
                    className={cn(
                      "bg-surface flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1",
                      friendshipId === f.id ? "ring-pen ring-2" : "ring-line",
                    )}
                  >
                    <input
                      type="radio"
                      name="dd-friend"
                      className="accent-pen size-4"
                      checked={friendshipId === f.id}
                      onChange={() => setFriendshipId(f.id)}
                    />
                    {f.profile.photoUrl ? (
                      <img
                        src={f.profile.photoUrl}
                        alt=""
                        className="size-10 rounded-full object-cover"
                      />
                    ) : (
                      <span className="bg-surface-2 size-10 rounded-full" aria-hidden />
                    )}
                    <span className="font-medium">{f.profile.displayName}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <Field label="Suggest a campus spot (optional)">
            {(p) => (
              <Select {...p} value={hotspotId} onChange={(e) => setHotspotId(e.target.value)}>
                <option value="">Decide later</option>
                {catalog.data?.hotspots.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Note (optional)" hint="Everyone sees this once all four have said yes.">
            {(p) => (
              <Textarea
                {...p}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Field>
          <Button block size="lg" disabled={!friendshipId} loading={busy} onClick={submit}>
            Send invite
          </Button>
        </div>
      )}
    </Sheet>
  );
}

type Seat = {
  role: string;
  you: boolean;
  response: "PENDING" | "ACCEPTED" | "DECLINED";
  person: Mini | null;
  placeholder: string | null;
};
export type DoubleDateItem = {
  id: string;
  status: "PROPOSED" | "CONFIRMED" | "DECLINED" | "CANCELLED" | "EXPIRED";
  myRole: "ORGANIZER" | "ORGANIZER_PARTNER" | "FRIEND" | "FRIEND_PARTNER";
  needsMyAnswer: boolean;
  waitingOn: number;
  seats: Seat[];
  note: string | null;
  hotspot: string | null;
  conversationId: string | null;
  expiresAt: string;
};

const STATUS: Record<DoubleDateItem["status"], string> = {
  PROPOSED: "Waiting for answers",
  CONFIRMED: "It's on, everyone's in",
  DECLINED: "Not happening this time",
  CANCELLED: "Called off",
  EXPIRED: "Expired",
};

function SeatView({ s }: { s: Seat }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      {s.person?.photoUrl ? (
        <img src={s.person.photoUrl} alt="" className="size-9 rounded-full object-cover" />
      ) : (
        <span
          className="bg-surface-2 text-ink-3 grid size-9 place-items-center rounded-full text-sm"
          aria-hidden
        >
          ?
        </span>
      )}
      <span className="min-w-0 truncate text-sm">
        {s.you ? "You" : (s.person?.displayName ?? s.placeholder)}
        {s.person && !s.you && s.response === "ACCEPTED" ? (
          <span className="text-ink-3"> is in</span>
        ) : null}
      </span>
    </li>
  );
}

export function DoubleDateCard({ d }: { d: DoubleDateItem }) {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const matches = useQuery({
    queryKey: ["matches"],
    queryFn: () => api<{ items: { id: string; other: Mini }[] }>("/api/matches"),
    enabled: choosing,
  });
  const [matchId, setMatchId] = useState<string | null>(null);
  async function respond(body: Record<string, unknown>) {
    setBusy(true);
    try {
      await api(`/api/double-dates/${d.id}/respond`, { body });
      qc.invalidateQueries({ queryKey: ["double-dates"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      setChoosing(false);
      toast(body.accept ? "You're in" : "Declined. Nobody is told it was you", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (
      !(await confirm({
        title: "Call off this double date?",
        body: "The chat closes for all four of you.",
        action: "Call it off",
        danger: true,
      }))
    )
      return;
    await api(`/api/double-dates/${d.id}/cancel`, { body: {} }).catch(() => {});
    qc.invalidateQueries({ queryKey: ["double-dates"] });
  }
  const open = d.status === "PROPOSED" || d.status === "CONFIRMED";
  return (
    <article className="bg-surface shadow-soft rounded-paper p-5">
      <p className="text-ink-2 text-sm font-semibold">{STATUS[d.status]}</p>
      <ul className="mt-3 grid grid-cols-2 gap-3" aria-label="Who's going">
        {d.seats.map((s) => (
          <SeatView key={s.role} s={s} />
        ))}
      </ul>
      {d.hotspot ? <p className="text-ink-2 mt-3 text-sm">Suggested spot: {d.hotspot}</p> : null}
      {d.note && d.status === "CONFIRMED" ? (
        <p className="mt-2 text-sm whitespace-pre-wrap">“{d.note}”</p>
      ) : null}
      {d.status === "PROPOSED" && !d.needsMyAnswer ? (
        <p className="text-ink-2 mt-3 text-sm">
          Waiting on {d.waitingOn} {d.waitingOn === 1 ? "person" : "people"}. Expires{" "}
          {new Date(d.expiresAt).toLocaleDateString()}.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {d.needsMyAnswer && d.myRole === "FRIEND" ? (
          <>
            <Button size="sm" onClick={() => setChoosing(true)}>
              Choose your date
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={busy}
              onClick={() => respond({ accept: false })}
            >
              Decline
            </Button>
          </>
        ) : d.needsMyAnswer ? (
          <>
            <Button size="sm" loading={busy} onClick={() => respond({ accept: true })}>
              I&apos;m in
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={busy}
              onClick={() => respond({ accept: false })}
            >
              Decline
            </Button>
          </>
        ) : null}
        {d.conversationId ? (
          <Link
            href={`/chats/${d.conversationId}`}
            className="tap bg-pen-fill text-on-accent inline-flex items-center rounded-xl px-3.5 text-sm font-medium"
          >
            Open group chat
          </Link>
        ) : null}
        {open && !d.needsMyAnswer ? (
          <Button size="sm" variant="ghost" onClick={cancel}>
            Call off
          </Button>
        ) : null}
      </div>
      <Sheet
        open={choosing}
        onOpenChange={setChoosing}
        title="Who would you bring?"
        description="Pick one of your matches. They'll be asked too, and won't see the other pair until everyone says yes."
      >
        {matches.isLoading ? (
          <LoadingList rows={2} />
        ) : !matches.data?.items.length ? (
          <EmptyState title="No matches yet" body="You need a Spark match to join a double date." />
        ) : (
          <div className="space-y-3">
            <ul className="space-y-2">
              {matches.data.items.map((m) => (
                <li key={m.id}>
                  <label
                    className={cn(
                      "bg-surface flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1",
                      matchId === m.id ? "ring-pen ring-2" : "ring-line",
                    )}
                  >
                    <input
                      type="radio"
                      name={`dd-match-${d.id}`}
                      className="accent-pen size-4"
                      checked={matchId === m.id}
                      onChange={() => setMatchId(m.id)}
                    />
                    {m.other.photoUrl ? (
                      <img
                        src={m.other.photoUrl}
                        alt=""
                        className="size-10 rounded-full object-cover"
                      />
                    ) : null}
                    <span className="font-medium">{m.other.displayName}</span>
                  </label>
                </li>
              ))}
            </ul>
            <Button
              block
              disabled={!matchId}
              loading={busy}
              onClick={() => respond({ accept: true, matchId })}
            >
              Ask them
            </Button>
          </div>
        )}
      </Sheet>
    </article>
  );
}
