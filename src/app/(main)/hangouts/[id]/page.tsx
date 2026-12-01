"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Chip, DemoBadge } from "@/components/ui/chip";
import { Card, ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ReportSheet } from "@/components/social/report-sheet";
import { when, type HangoutCardData } from "@/components/hangouts/hangout-card";
import { MissedConnections } from "@/components/hangouts/missed-connections";

type Person = { userId: string; displayName: string; photoUrl: string | null };
type Detail = HangoutCardData & {
  description: string;
  conversationId: string | null;
  participants: (Person & { role: string })[];
  requests: Person[];
};

export default function HangoutDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["hangout", id],
    queryFn: () => api<Detail>(`/api/hangouts/${id}`),
    retry: false,
  });
  const flags = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<{ flags: { missedConnections?: boolean } }>("/api/catalog"),
    staleTime: 5 * 60_000,
  });
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(false);
  async function act(action: string, body: unknown = {}, msg?: string) {
    setBusy(true);
    try {
      await api(`/api/hangouts/${id}/${action}`, { body });
      if (msg) toast(msg, "success");
      qc.invalidateQueries({ queryKey: ["hangout", id] });
      qc.invalidateQueries({ queryKey: ["hangouts"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy(false);
    }
  }
  if (q.isLoading)
    return (
      <div className="p-5">
        <LoadingList rows={3} />
      </div>
    );
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const h = q.data!;
  const open = h.status === "OPEN";
  const attended = h.isHost || h.myStatus === "ACCEPTED";
  return (
    <div className="space-y-4 px-5 pt-4 pb-10">
      <button className="tap text-ink-2 text-sm font-medium" onClick={() => router.back()}>
        ← Back
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="hangout">{h.category}</Chip>
        <Chip>{h.joinPolicy === "APPROVAL" ? "Request to join" : "Open to join"}</Chip>
        {h.visibility === "FRIENDS" ? <Chip tone="circle">Friends only</Chip> : null}
        {h.status !== "OPEN" ? (
          <Chip>
            {h.status === "FULL" ? "Full" : h.status === "CANCELLED" ? "Cancelled" : "Ended"}
          </Chip>
        ) : null}
        {h.isDemo ? <DemoBadge /> : null}
      </div>
      <h1 className="display text-4xl leading-tight font-semibold">{h.title}</h1>
      <p className="text-ink-2">
        {when(h.startsAt, h.endsAt)} · 📍 {h.hotspot?.name}
      </p>
      <Card>
        <p className="leading-relaxed whitespace-pre-wrap">{h.description}</p>
      </Card>
      <section>
        <h2 className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase">
          Going · {h.accepted}/{h.capacity}
        </h2>
        {h.participants.length ? (
          <ul className="flex flex-wrap gap-3">
            {h.participants.map((p) => (
              <li
                key={p.userId}
                className="bg-surface ring-line flex items-center gap-2 rounded-full py-1 pr-3 pl-1 ring-1"
              >
                {}
                {p.photoUrl ? (
                  <img src={p.photoUrl} alt="" className="size-8 rounded-full object-cover" />
                ) : (
                  <span className="bg-surface-2 size-8 rounded-full" />
                )}
                <span className="text-sm font-medium">
                  {p.displayName}
                  {p.role === "HOST" ? " · host" : ""}
                </span>
                {h.isHost && p.role !== "HOST" ? (
                  <button
                    className="tap text-ink-3 -my-2 text-xs"
                    aria-label={`Remove ${p.displayName}`}
                    onClick={() =>
                      confirm(`Remove ${p.displayName}?`) && act("remove", { userId: p.userId })
                    }
                  >
                    ✕
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-2 text-sm">Join to see who&apos;s going.</p>
        )}
      </section>
      {h.isHost && h.requests.length ? (
        <section>
          <h2 className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase">
            Requests
          </h2>
          <ul className="space-y-2">
            {h.requests.map((r) => (
              <li
                key={r.userId}
                className="bg-surface ring-line flex items-center gap-3 rounded-2xl p-3 ring-1"
              >
                <span className="flex-1 font-medium">{r.displayName}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => act("approve", { userId: r.userId, decision: "decline" })}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="hangout"
                  disabled={busy}
                  onClick={() => act("approve", { userId: r.userId, decision: "approve" })}
                >
                  Approve
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="space-y-3 pt-2">
        {h.conversationId ? (
          <Link
            href={`/chats/${h.conversationId}`}
            className="bg-ink text-bg flex h-14 items-center justify-center rounded-[20px] font-semibold"
          >
            Open group chat
          </Link>
        ) : null}
        {!h.isHost && !h.myStatus && open ? (
          <Button
            variant="hangout"
            size="lg"
            block
            loading={busy}
            onClick={() =>
              act("join", {}, h.joinPolicy === "APPROVAL" ? "Request sent" : "You're in!")
            }
          >
            {h.joinPolicy === "APPROVAL" ? "Request to join" : "Join"}
          </Button>
        ) : null}
        {!h.isHost && (h.myStatus === "ACCEPTED" || h.myStatus === "REQUESTED") ? (
          <Button
            variant="secondary"
            block
            loading={busy}
            onClick={() => act("leave", {}, "You left the hangout")}
          >
            {h.myStatus === "REQUESTED" ? "Withdraw request" : "Leave"}
          </Button>
        ) : null}
        {h.isHost && h.status !== "CANCELLED" && h.status !== "COMPLETED" ? (
          <Button
            variant="danger"
            block
            loading={busy}
            onClick={() =>
              confirm("Cancel this hangout for everyone?") && act("cancel", {}, "Hangout cancelled")
            }
          >
            Cancel hangout
          </Button>
        ) : null}
        {!h.isHost ? (
          <Button variant="ghost" block onClick={() => setReport(true)}>
            Report this hangout
          </Button>
        ) : null}
      </div>
      {attended && flags.data?.flags.missedConnections ? (
        <MissedConnections hangoutId={h.id} />
      ) : null}
      <p className="text-ink-3 text-xs">
        Meet in public, tell a friend where you&apos;re going, and leave whenever you like. FLAMES
        never shares anyone&apos;s location.
      </p>
      <ReportSheet open={report} onOpenChange={setReport} targetType="HANGOUT" targetId={h.id} />
    </div>
  );
}
