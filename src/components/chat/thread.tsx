"use client";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, newClientId } from "@/lib/client/api";
import { IconButton } from "@/components/ui/button";
import { ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { ReportSheet } from "@/components/social/report-sheet";
import { Sheet } from "@/components/ui/sheet";
import { DemoBadge } from "@/components/ui/chip";
import { onRealtime } from "@/components/shell/realtime";
import { cn } from "@/components/ui/cn";
import { MESSAGE_MAX } from "@/lib/validation/domain";

type Msg = {
  id: string;
  clientMessageId: string | null;
  senderId: string | null;
  mine: boolean;
  type: string;
  body: string;
  deleted: boolean;
  createdAt: string;
  replyTo: { id: string; body: string; senderId: string | null } | null;
  reactions: { emoji: string; count: number; mine: boolean }[];
};
type Detail = {
  id: string;
  kind: "DATING" | "FRIEND" | "HANGOUT" | "GROUP";
  archived: boolean;
  muted: boolean;
  matchId?: string;
  friendshipId?: string;
  hangoutId?: string;
  circleId?: string;
  members: {
    userId: string;
    displayName: string;
    photoUrl: string | null;
    isMe: boolean;
    lastReadMessageId: string | null;
  }[];
};
type Pending = {
  clientMessageId: string;
  body: string;
  replyTo: Msg["replyTo"];
  status: "sending" | "failed";
};
const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];

export function ChatThread({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: ["conversation", id],
    queryFn: () => api<Detail>(`/api/conversations/${id}`),
    retry: false,
  });
  const msgs = useInfiniteQuery({
    queryKey: ["messages", id],
    queryFn: ({ pageParam }) =>
      api<{ items: Msg[]; nextCursor: string | null }>(
        `/api/conversations/${id}/messages${pageParam ? `?cursor=${pageParam}` : ""}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (l) => l.nextCursor,
    retry: false,
  });
  const [pending, setPending] = useState<Pending[]>([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [picker, setPicker] = useState<string | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [report, setReport] = useState<{ messageIds: string[] } | null>(null);
  const [ideas, setIdeas] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);

  const all = useMemo(
    () => (msgs.data ? [...msgs.data.pages].reverse().flatMap((p) => p.items) : []),
    [msgs.data],
  );
  const confirmed = new Set(all.map((m) => m.clientMessageId).filter(Boolean));
  const visiblePending = pending.filter((p) => !confirmed.has(p.clientMessageId));
  const names = useMemo(
    () => new Map(detail.data?.members.map((m) => [m.userId, m.displayName])),
    [detail.data],
  );
  const other = detail.data?.members.find((m) => !m.isMe);
  const group = detail.data?.kind === "HANGOUT" || detail.data?.kind === "GROUP";
  const lastMine = [...all].reverse().find((m) => m.mine);
  const seen =
    !group &&
    other?.lastReadMessageId &&
    lastMine &&
    all.findIndex((m) => m.id === other.lastReadMessageId) >=
      all.findIndex((m) => m.id === lastMine.id);

  useLayoutEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [all.length, visiblePending.length]);

  // Mark read when the newest message changes.
  const newest = all.at(-1);
  useEffect(() => {
    if (newest && !newest.mine)
      api(`/api/conversations/${id}/read`, { body: { messageId: newest.id } })
        .then(() => qc.invalidateQueries({ queryKey: ["conversations"] }))
        .catch(() => {});
  }, [newest, id, qc]);

  useEffect(
    () =>
      onRealtime((e) => {
        if (e.type === "typing" && e.conversationId === id) {
          setTyping(names.get(e.userId) ?? "Someone");
          setTimeout(() => setTyping(null), 4000);
        }
      }),
    [id, names],
  );

  async function send(body: string, clientMessageId = newClientId(), reply = replyTo) {
    const replyRef = reply ? { id: reply.id, body: reply.body, senderId: reply.senderId } : null;
    setPending((p) => [
      ...p.filter((x) => x.clientMessageId !== clientMessageId),
      { clientMessageId, body, replyTo: replyRef, status: "sending" },
    ]);
    setText("");
    setReplyTo(null);
    try {
      await api(`/api/conversations/${id}/messages`, {
        body: { clientMessageId, body, replyToId: replyRef?.id ?? null },
      });
      await qc.invalidateQueries({ queryKey: ["messages", id] });
      setPending((p) => p.filter((x) => x.clientMessageId !== clientMessageId));
    } catch (e) {
      setPending((p) =>
        p.map((x) => (x.clientMessageId === clientMessageId ? { ...x, status: "failed" } : x)),
      );
      toast(e instanceof Error ? e.message : "Message not sent", "error");
    }
  }

  async function react(m: Msg, emoji: string) {
    setPicker(null);
    await api(`/api/conversations/${id}/reactions`, { body: { messageId: m.id, emoji } }).catch(
      () => toast("Couldn't react", "error"),
    );
    qc.invalidateQueries({ queryKey: ["messages", id] });
  }

  async function leave() {
    const d = detail.data!;
    const msg =
      d.kind === "DATING"
        ? "Unmatch? The chat closes for both of you."
        : d.kind === "FRIEND"
          ? "Remove friend? The chat closes for both of you."
          : "Leave this group?";
    if (!confirm(msg)) return;
    try {
      if (d.kind === "DATING") await api(`/api/matches/${d.matchId}/unmatch`, { body: {} });
      else if (d.kind === "FRIEND")
        await api(`/api/friends/${d.friendshipId}`, { method: "DELETE" });
      else if (d.kind === "HANGOUT") await api(`/api/hangouts/${d.hangoutId}/leave`, { body: {} });
      else await api(`/api/circles/${d.circleId}/leave`, { body: {} });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      router.replace("/chats");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    }
  }

  async function mute() {
    await api(`/api/conversations/${id}/mute`, {
      body: { hours: detail.data?.muted ? 0 : 24 * 7 },
    }).catch(() => {});
    qc.invalidateQueries({ queryKey: ["conversation", id] });
  }

  function onType(v: string) {
    setText(v);
    if (Date.now() - lastTyping.current > 3000 && v) {
      lastTyping.current = Date.now();
      api(`/api/conversations/${id}/typing`, { body: {} }).catch(() => {});
    }
  }

  if (detail.error || msgs.error)
    return (
      <div className="pt-10">
        <ErrorState error={detail.error ?? msgs.error} />
        <div className="text-center">
          <Link href="/chats" className="text-coral-ink font-medium">
            Back to chats
          </Link>
        </div>
      </div>
    );

  const d = detail.data;
  const title = d
    ? group
      ? d.kind === "HANGOUT"
        ? "Hangout chat"
        : "Circle chat"
      : (other?.displayName ?? "")
    : "";
  return (
    <div className="flex h-[calc(100dvh-52px-env(safe-area-inset-top))] flex-col">
      <header className="border-line flex items-center gap-2 border-b px-2 pb-2">
        <IconButton label="Back to chats" onClick={() => router.push("/chats")}>
          ←
        </IconButton>
        {!group && other?.photoUrl ? (
          <img src={other.photoUrl} alt="" className="size-10 rounded-xl object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-semibold">{title}</h1>
          <p className="text-ink-3 truncate text-xs" aria-live="polite">
            {typing
              ? `${typing} is typing…`
              : group
                ? `${d?.members.length ?? 0} members`
                : d?.kind === "DATING"
                  ? "Spark match"
                  : "Friend"}
          </p>
        </div>
        {d ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              className="tap text-ink-2 hover:bg-surface-2 rounded-full px-3 text-xl"
              aria-label="Conversation options"
            >
              ⋯
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="bg-surface shadow-lift ring-line z-50 min-w-52 rounded-2xl p-1.5 ring-1"
              >
                <MenuItem onSelect={mute}>{d.muted ? "Unmute" : "Mute for a week"}</MenuItem>
                {d.kind === "DATING" ? (
                  <MenuItem onSelect={() => setIdeas(true)}>Date ideas</MenuItem>
                ) : null}
                {!group && other ? (
                  <MenuItem
                    onSelect={() =>
                      setReport({
                        messageIds: all
                          .filter((m) => !m.mine)
                          .slice(-5)
                          .map((m) => m.id),
                      })
                    }
                  >
                    Report {other.displayName}
                  </MenuItem>
                ) : null}
                {d.kind === "HANGOUT" ? (
                  <MenuItem onSelect={() => router.push(`/hangouts/${d.hangoutId}`)}>
                    View hangout
                  </MenuItem>
                ) : null}
                <MenuItem danger onSelect={leave}>
                  {d.kind === "DATING"
                    ? "Unmatch"
                    : d.kind === "FRIEND"
                      ? "Remove friend"
                      : "Leave"}
                </MenuItem>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
      </header>

      <div
        className="flex-1 overflow-y-auto px-3 py-4"
        role="log"
        aria-label="Messages"
        aria-live="polite"
      >
        {msgs.hasNextPage ? (
          <div className="mb-3 text-center">
            <button
              className="tap text-ink-2 hover:bg-surface-2 rounded-full px-4 text-sm font-medium"
              onClick={() => msgs.fetchNextPage()}
            >
              {msgs.isFetchingNextPage ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        ) : null}
        {msgs.isLoading ? <LoadingList rows={3} /> : null}
        {!msgs.isLoading && all.length === 0 && visiblePending.length === 0 ? (
          <p className="text-ink-2 mx-auto mt-10 max-w-xs text-center text-sm">
            Say hello. Be kind, be yourself — and you can always block or report from the ⋯ menu.
          </p>
        ) : null}
        <ul className="space-y-1.5">
          {all.map((m, i) => {
            const prev = all[i - 1];
            const showName = group && !m.mine && prev?.senderId !== m.senderId;
            return (
              <li key={m.id} className={cn("flex flex-col", m.mine ? "items-end" : "items-start")}>
                {showName ? (
                  <span className="text-ink-3 mt-2 mb-0.5 ml-3 text-xs font-medium">
                    {names.get(m.senderId ?? "") ?? "Former member"}
                  </span>
                ) : null}
                <Bubble
                  m={m}
                  onReply={() => setReplyTo(m)}
                  onPick={() => setPicker(picker === m.id ? null : m.id)}
                  names={names}
                />
                <AnimatePresence>
                  {picker === m.id ? (
                    <motion.div
                      initial={{ opacity: 0, y: -4, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="bg-surface shadow-lift ring-line mt-1 flex gap-1 rounded-full p-1 ring-1"
                      role="toolbar"
                      aria-label="React"
                    >
                      {REACTIONS.map((e) => (
                        <button
                          key={e}
                          className="tap hover:bg-surface-2 grid place-items-center rounded-full text-xl"
                          onClick={() => react(m, e)}
                          aria-label={`React ${e}`}
                        >
                          {e}
                        </button>
                      ))}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
          {visiblePending.map((p) => (
            <li key={p.clientMessageId} className="flex flex-col items-end">
              <div
                className={cn(
                  "bg-coral max-w-[80%] rounded-[20px] rounded-br-md px-4 py-2.5 text-[15px] text-white",
                  p.status === "sending" && "opacity-70",
                )}
              >
                {p.body}
              </div>
              {p.status === "failed" ? (
                <button
                  className="tap text-danger-ink mt-0.5 text-xs font-medium"
                  onClick={() => send(p.body, p.clientMessageId, null)}
                >
                  Not sent — tap to retry
                </button>
              ) : (
                <span className="text-ink-3 mt-0.5 text-[11px]">Sending…</span>
              )}
            </li>
          ))}
        </ul>
        {seen ? <p className="text-ink-3 mt-1 text-right text-[11px]">Seen</p> : null}
        <div ref={bottom} />
      </div>

      {d?.archived ? (
        <p className="pb-safe border-line text-ink-2 border-t px-5 py-4 text-center text-sm">
          This conversation is closed.
        </p>
      ) : (
        <form
          className="pb-safe border-line bg-bg border-t px-3 pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send(text.trim());
          }}
        >
          {replyTo ? (
            <div className="bg-surface-2 mb-2 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm">
              <span className="text-ink-2 min-w-0 flex-1 truncate">
                Replying to: {replyTo.body}
              </span>
              <button
                type="button"
                className="tap text-ink-3"
                aria-label="Cancel reply"
                onClick={() => setReplyTo(null)}
              >
                ✕
              </button>
            </div>
          ) : null}
          <div className="flex items-end gap-2 pb-2">
            <label htmlFor="composer" className="sr-only">
              Message
            </label>
            <textarea
              id="composer"
              rows={1}
              value={text}
              maxLength={MESSAGE_MAX}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (text.trim()) send(text.trim());
                }
              }}
              placeholder="Message"
              className="bg-surface ring-line-strong focus:ring-coral-ink max-h-32 min-h-11 flex-1 resize-none rounded-[22px] px-4 py-2.5 text-[15px] ring-1 focus:ring-2 focus:outline-none"
            />
            <IconButton
              type="submit"
              label="Send"
              tone="accent"
              disabled={!text.trim()}
              className="size-11"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
                <path d="M3 20.5 21 12 3 3.5l2 7 9 1.5-9 1.5-2 7Z" />
              </svg>
            </IconButton>
          </div>
        </form>
      )}
      {d?.kind === "DATING" && d.matchId ? (
        <DateIdeas open={ideas} onOpenChange={setIdeas} matchId={d.matchId} />
      ) : null}
      {other ? (
        <ReportSheet
          open={!!report}
          onOpenChange={(o) => !o && setReport(null)}
          targetType="USER"
          targetId={other.userId}
          name={other.displayName}
          evidenceMessageIds={report?.messageIds ?? []}
          onDone={() => router.replace("/chats")}
        />
      ) : null}
    </div>
  );
}

function MenuItem({
  children,
  onSelect,
  danger,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  danger?: boolean;
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        "data-[highlighted]:bg-surface-2 flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-[15px] outline-none",
        danger && "text-danger-ink",
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}

function Bubble({
  m,
  onReply,
  onPick,
  names,
}: {
  m: Msg;
  onReply: () => void;
  onPick: () => void;
  names: Map<string, string>;
}) {
  return (
    <div className="group flex max-w-[82%] items-end gap-1">
      {m.mine ? <BubbleActions onReply={onReply} onPick={onPick} /> : null}
      <div>
        <button
          type="button"
          onClick={onPick}
          onDoubleClick={onReply}
          aria-label={
            m.deleted
              ? "Deleted message"
              : `${m.mine ? "You" : (names.get(m.senderId ?? "") ?? "They")}: ${m.body}. Tap for reactions.`
          }
          className={cn(
            "block rounded-[20px] px-4 py-2.5 text-left text-[15px] leading-snug break-words whitespace-pre-wrap",
            m.mine
              ? "bg-coral rounded-br-md text-white"
              : "bg-surface ring-line rounded-bl-md ring-1",
            m.deleted && "italic opacity-60",
          )}
        >
          {m.replyTo ? (
            <span
              className={cn(
                "mb-1 block border-l-2 pl-2 text-xs",
                m.mine ? "border-white/60 text-white/80" : "border-line-strong text-ink-3",
              )}
            >
              {m.replyTo.body}
            </span>
          ) : null}
          {m.deleted ? "Message deleted" : m.body}
        </button>
        {m.reactions.length ? (
          <div className={cn("-mt-1.5 flex gap-1", m.mine ? "justify-end pr-2" : "pl-2")}>
            {m.reactions.map((r) => (
              <span
                key={r.emoji}
                className={cn(
                  "bg-surface shadow-soft rounded-full px-1.5 text-xs ring-1",
                  r.mine ? "ring-coral" : "ring-line",
                )}
              >
                {r.emoji}
                {r.count > 1 ? ` ${r.count}` : ""}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {!m.mine ? <BubbleActions onReply={onReply} onPick={onPick} /> : null}
    </div>
  );
}

function BubbleActions({ onReply }: { onReply: () => void; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onReply}
      className="tap text-ink-3 shrink-0 rounded-full text-sm opacity-0 transition group-hover:opacity-100 focus:opacity-100"
      aria-label="Reply"
    >
      ↩
    </button>
  );
}

type Idea = {
  id: string;
  name: string;
  category: string;
  description: string;
  shared: boolean;
  isDemo: boolean;
};
function DateIdeas({
  open,
  onOpenChange,
  matchId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  matchId: string;
}) {
  const q = useQuery({
    queryKey: ["date-ideas", matchId],
    queryFn: () => api<{ items: Idea[] }>(`/api/date-ideas?matchId=${matchId}`),
    enabled: open,
  });
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Date ideas"
      description="Public campus spots — shared favourites first."
    >
      {q.isLoading ? (
        <LoadingList rows={3} />
      ) : (
        <ul className="space-y-2">
          {q.data?.items.map((i) => (
            <li key={i.id} className="bg-surface ring-line rounded-2xl p-4 ring-1">
              <p className="flex items-center gap-2 font-semibold">
                {i.name}{" "}
                {i.shared ? (
                  <span className="text-coral-ink text-xs font-medium">You both like this</span>
                ) : null}{" "}
                {i.isDemo ? <DemoBadge /> : null}
              </p>
              <p className="text-ink-2 mt-1 text-sm">{i.description}</p>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
