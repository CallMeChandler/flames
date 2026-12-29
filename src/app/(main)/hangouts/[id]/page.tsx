"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { ArrowLeft, X } from "@phosphor-icons/react";
import { Button, buttonClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useConfirm } from "@/components/ui/confirm";
import { fitWords } from "@/components/paper/paper";
import { Art } from "@/components/paper/sticker";
import { TearOff } from "@/components/hangouts/tear-off";
import { Chip, DemoBadge } from "@/components/ui/chip";
import { ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ReportSheet } from "@/components/social/report-sheet";
import { lookFor, when, type HangoutCardData } from "@/components/hangouts/hangout-card";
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
  const confirm = useConfirm();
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
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
      return false;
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
  const look = lookFor(h.category);
  const attended = h.isHost || h.myStatus === "ACCEPTED";
  return (
    <div className="space-y-7 px-4 pt-1 pb-10">
      <Link href="/hangouts" className={buttonClass("ghost", "sm", "-ml-2")}>
        <ArrowLeft size={18} weight="bold" aria-hidden />
        Notice board
      </Link>
      <div className="on-paper relative">
        <Art name="pin" size={42} className="absolute -top-4 left-1/2 z-10 -translate-x-1/2" />
        <div className={cn("shadow-soft rounded-t-[8px] px-5 pt-9 pb-7", look.paper)}>
          <div className="flex items-start gap-3">
            <div className="@container min-w-0 flex-1">
              <h1
                className="display leading-[0.98] break-words"
                style={{ fontSize: fitWords(h.title, 2.7) }}
              >
                {h.title}
              </h1>
            </div>
            <Art name={look.art} size={72} className="rotate-6" />
          </div>
          <p className="mt-4 text-lg font-semibold">{when(h.startsAt, h.endsAt)}</p>
          <p className="text-ink-2">{h.hotspot?.name ?? "Place to be decided"}</p>
          <p className="hand mt-5 text-xl leading-snug whitespace-pre-wrap">{h.description}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {h.visibility === "FRIENDS" ? <Chip>Friends only</Chip> : null}
            {h.status !== "OPEN" ? (
              <Chip>
                {h.status === "FULL" ? "Full" : h.status === "CANCELLED" ? "Cancelled" : "Ended"}
              </Chip>
            ) : null}
            {h.isDemo ? <DemoBadge /> : null}
          </div>
        </div>
        <TearOff
          key={h.myStatus ?? "none"}
          capacity={h.capacity}
          accepted={h.accepted}
          paper={look.paper}
          busy={busy}
          label={
            !h.isHost && (!h.myStatus || h.myStatus === "LEFT") && open
              ? h.joinPolicy === "APPROVAL"
                ? "Ask to join"
                : "Join"
              : null
          }
          onTear={() =>
            act(
              "join",
              {},
              h.joinPolicy === "APPROVAL" ? "The host will see your request" : "You're in!",
            )
          }
        />
      </div>
      {!h.isHost && !h.myStatus && open ? (
        <p className="text-ink-2 -mt-3 text-sm font-medium">
          {h.joinPolicy === "APPROVAL"
            ? "Pull the tab down to ask. The host says yes or no."
            : "Pull the tab down to join."}
        </p>
      ) : null}
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          {h.accepted} of {h.capacity} going
        </h2>
        {h.participants.length ? (
          <ul className="flex flex-wrap gap-3">
            {h.participants.map((p) => (
              <li
                key={p.userId}
                className="bg-surface shadow-soft flex items-center gap-2 rounded-full py-1 pr-3 pl-1"
              >
                {}
                {p.photoUrl ? (
                  <img src={p.photoUrl} alt="" className="size-8 rounded-full object-cover" />
                ) : (
                  <span className="bg-surface-2 size-8 rounded-full" />
                )}
                <span className="text-sm font-medium">
                  {p.displayName}
                  {p.role === "HOST" ? " (host)" : ""}
                </span>
                {h.isHost && p.role !== "HOST" ? (
                  <button
                    className="tap text-ink-3 -my-2 text-xs"
                    aria-label={`Remove ${p.displayName}`}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: `Remove ${p.displayName}?`,
                          body: "They'll leave the hangout and its chat.",
                          action: "Remove",
                          danger: true,
                        })
                      )
                        await act("remove", { userId: p.userId });
                    }}
                  >
                    <X size={16} weight="bold" aria-hidden />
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
          <h2 className="mb-3 text-lg font-semibold">Requests</h2>
          <ul className="space-y-2">
            {h.requests.map((r) => (
              <li
                key={r.userId}
                className="bg-surface shadow-soft rounded-paper flex items-center gap-3 p-3 pl-4"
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
            className="bg-ink text-bg rounded-paper flex h-14 items-center justify-center font-semibold"
          >
            Open group chat
          </Link>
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
            onClick={async () => {
              if (
                await confirm({
                  title: "Cancel this hangout?",
                  body: "Everyone who joined will be told it's off.",
                  action: "Cancel it",
                  danger: true,
                })
              )
                await act("cancel", {}, "Hangout cancelled");
            }}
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
      <p className="text-ink-2 text-sm">
        Meet in public, tell a friend where you&apos;re going, and leave whenever you like. FLAMES
        never shares anyone&apos;s location.
      </p>
      <ReportSheet open={report} onOpenChange={setReport} targetType="HANGOUT" targetId={h.id} />
    </div>
  );
}
