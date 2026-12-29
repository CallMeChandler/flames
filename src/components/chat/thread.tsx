"use client";
import {
  ArrowBendUpLeft,
  ArrowLeft,
  DotsThree,
  Image as ImageIcon,
  PaperPlaneRight,
  X,
} from "@phosphor-icons/react";
import { useConfirm } from "@/components/ui/confirm";
import { Art } from "@/components/paper/sticker";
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
import { PlanDoubleDate } from "@/components/dating/double-date";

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
  gif: { id: string; url: string } | null;
  attachments: { id: string; url: string; width: number | null; height: number | null }[];
};
type Flags = {
  flags: { chatImages?: boolean; gifs?: boolean; gifProvider?: string; doubleDates?: boolean };
};
type Detail = {
  id: string;
  kind: "DATING" | "FRIEND" | "HANGOUT" | "GROUP" | "DOUBLE_DATE";
  archived: boolean;
  muted: boolean;
  groupName: string | null;
  matchId?: string;
  friendshipId?: string;
  hangoutId?: string;
  circleId?: string;
  doubleDateId?: string;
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
  /** Photos and GIFs can't be blindly re-sent from the pending row; they're dropped on failure. */
  media?: boolean;
};
const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"];
/** The same reactions, drawn from the sticker set so they look alike on every phone. */
const REACTION_ART: Record<string, { art: string; name: string }> = {
  "❤️": { art: "heart", name: "heart" },
  "😂": { art: "lol", name: "laughing" },
  "😮": { art: "wow", name: "surprised" },
  "😢": { art: "sad", name: "sad" },
  "🔥": { art: "fire", name: "fire" },
  "👍": { art: "thumb", name: "thumbs up" },
};
const Reaction = ({ emoji, size }: { emoji: string; size: number }) => {
  const r = REACTION_ART[emoji];
  return r ? <Art name={r.art} size={size} /> : <>{emoji}</>;
};

export function ChatThread({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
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
  const [report, setReport] = useState<{
    userId: string;
    name: string;
    messageIds: string[];
  } | null>(null);
  const [pickReport, setPickReport] = useState(false);
  const [planDD, setPlanDD] = useState(false);
  const [ideas, setIdeas] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<Flags>("/api/catalog"),
    staleTime: 5 * 60_000,
  });
  const flags = catalog.data?.flags ?? {};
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
  const group =
    detail.data?.kind === "HANGOUT" ||
    detail.data?.kind === "GROUP" ||
    detail.data?.kind === "DOUBLE_DATE";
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

  async function sendMedia(label: string, payload: () => Promise<Record<string, unknown>>) {
    const clientMessageId = newClientId();
    setPending((p) => [
      ...p,
      { clientMessageId, body: label, replyTo: null, status: "sending", media: true },
    ]);
    try {
      const extra = await payload();
      await api(`/api/conversations/${id}/messages`, {
        body: { clientMessageId, body: "", ...extra },
      });
      await qc.invalidateQueries({ queryKey: ["messages", id] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Not sent", "error");
    } finally {
      setPending((p) => p.filter((x) => x.clientMessageId !== clientMessageId));
    }
  }

  function sendPhoto(file: File) {
    if (file.size > 10 * 1024 * 1024) return toast("Photos must be 10 MB or smaller", "error");
    void sendMedia("Sending photo…", async () => {
      const intent = await api<{
        attachmentId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>(`/api/conversations/${id}/attachments`, {
        body: { mimeType: file.type, sizeBytes: file.size },
      });
      const put = await fetch(intent.uploadUrl, {
        method: "PUT",
        headers: intent.headers,
        body: file,
      });
      if (!put.ok) throw new Error("Upload failed. Check your connection and try again.");
      await api(`/api/conversations/${id}/attachment-finalize`, {
        body: { attachmentId: intent.attachmentId },
      });
      return { attachmentId: intent.attachmentId };
    });
  }

  function reportMember(userId: string, name: string) {
    setReport({
      userId,
      name,
      messageIds: all
        .filter((m) => m.senderId === userId)
        .slice(-5)
        .map((m) => m.id),
    });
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
    const [title, body, action] =
      d.kind === "DATING"
        ? ["Unmatch?", "The chat closes for both of you.", "Unmatch"]
        : d.kind === "FRIEND"
          ? ["Remove friend?", "The chat closes for both of you.", "Remove"]
          : d.kind === "DOUBLE_DATE"
            ? ["Call off this double date?", "The chat closes for all four of you.", "Call it off"]
            : ["Leave this group?", "You can join again later if there's room.", "Leave"];
    if (!(await confirm({ title: title!, body, action: action!, danger: true }))) return;
    try {
      if (d.kind === "DATING") await api(`/api/matches/${d.matchId}/unmatch`, { body: {} });
      else if (d.kind === "FRIEND")
        await api(`/api/friends/${d.friendshipId}`, { method: "DELETE" });
      else if (d.kind === "HANGOUT") await api(`/api/hangouts/${d.hangoutId}/leave`, { body: {} });
      else if (d.kind === "DOUBLE_DATE")
        await api(`/api/double-dates/${d.doubleDateId}/cancel`, { body: {} });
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
          <Link href="/chats" className="text-pen font-medium">
            Back to chats
          </Link>
        </div>
      </div>
    );

  const d = detail.data;
  const title = d
    ? group
      ? (d.groupName ?? (d.kind === "HANGOUT" ? "Hangout chat" : "Circle chat"))
      : (other?.displayName ?? "")
    : "";
  return (
    <div className="flex h-[calc(100dvh-52px-env(safe-area-inset-top))] flex-col">
      <header className="border-line flex items-center gap-2 border-b px-2 pb-2">
        <IconButton label="Back to chats" onClick={() => router.push("/chats")}>
          <ArrowLeft size={22} weight="bold" aria-hidden />
        </IconButton>
        {!group && other?.photoUrl ? (
          <img
            src={other.photoUrl}
            alt=""
            className="shadow-soft size-11 -rotate-3 rounded-[4px] border-2 border-white object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="display truncate text-2xl leading-tight">{title}</h1>
          <p className="text-ink-3 truncate text-xs" aria-live="polite">
            {typing
              ? `${typing} is typing…`
              : group
                ? `${d?.kind === "HANGOUT" ? "Hangout" : d?.kind === "DOUBLE_DATE" ? "Spark" : "Circle"}, ${d?.members.length ?? 0} members`
                : d?.kind === "DATING"
                  ? "Spark match"
                  : "Friend"}
          </p>
        </div>
        {d ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              className="tap text-ink-2 hover:bg-surface-2 grid place-items-center rounded-full px-2"
              aria-label="Conversation options"
            >
              <DotsThree size={28} weight="bold" aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="bg-surface shadow-lift z-50 min-w-52 rounded-2xl p-1.5"
              >
                <MenuItem onSelect={mute}>{d.muted ? "Unmute" : "Mute for a week"}</MenuItem>
                {d.kind === "DATING" ? (
                  <MenuItem onSelect={() => setIdeas(true)}>Date ideas</MenuItem>
                ) : null}
                {d.kind === "DATING" && flags.doubleDates ? (
                  <MenuItem onSelect={() => setPlanDD(true)}>Plan a double date</MenuItem>
                ) : null}
                {!group && other ? (
                  <MenuItem onSelect={() => reportMember(other.userId, other.displayName)}>
                    Report {other.displayName}
                  </MenuItem>
                ) : null}
                {group ? (
                  <MenuItem onSelect={() => setPickReport(true)}>Report a member</MenuItem>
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
                      : d.kind === "DOUBLE_DATE"
                        ? "Call off double date"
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
            Say hello. You can block or report from the menu at the top, any time.
          </p>
        ) : null}
        <ul className="space-y-1.5">
          {all.map((m, i) => {
            const prev = all[i - 1];
            const showName = group && !m.mine && prev?.senderId !== m.senderId;
            return (
              <motion.li
                key={m.id}
                // Incoming messages spring in from their side; your own sent message already
                // animated in as a pending bubble, so it doesn't pop twice.
                initial={m.mine ? false : { opacity: 0, x: -14, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 30 }}
                className={cn("flex flex-col", m.mine ? "items-end" : "items-start")}
              >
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
                      className="bg-surface shadow-lift mt-1 flex gap-1 rounded-full p-1"
                      role="toolbar"
                      aria-label="React"
                    >
                      {REACTIONS.map((e) => (
                        <button
                          key={e}
                          className="tap grid place-items-center rounded-full transition-transform duration-150 hover:-translate-y-1 hover:scale-125 active:scale-95"
                          onClick={() => react(m, e)}
                          aria-label={`React with ${REACTION_ART[e]?.name ?? e}`}
                        >
                          <Reaction emoji={e} size={30} />
                        </button>
                      ))}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.li>
            );
          })}
          {visiblePending.map((p) => (
            <motion.li
              key={p.clientMessageId}
              initial={{ opacity: 0, x: 14, y: 8, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 480, damping: 30 }}
              className="flex flex-col items-end"
            >
              <div
                className={cn(
                  "bg-pen-fill text-on-accent rounded-paper max-w-[80%] rounded-br-md px-4 py-2.5 text-[15px]",
                  p.status === "sending" && "opacity-70",
                )}
              >
                {p.body}
              </div>
              {p.status === "failed" && !p.media ? (
                <button
                  className="tap text-danger-ink mt-0.5 text-xs font-medium"
                  onClick={() => send(p.body, p.clientMessageId, null)}
                >
                  Not sent. Tap to try again
                </button>
              ) : (
                <span className="text-ink-3 mt-0.5 text-[11px]">Sending…</span>
              )}
            </motion.li>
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
                <X size={16} weight="bold" aria-hidden />
              </button>
            </div>
          ) : null}
          <div className="flex items-end gap-2 pb-2">
            {flags.chatImages ? (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) sendPhoto(f);
                  }}
                />
                <IconButton
                  type="button"
                  label="Send a photo"
                  className="size-11"
                  onClick={() => fileInput.current?.click()}
                >
                  <ImageIcon size={24} aria-hidden />
                </IconButton>
              </>
            ) : null}
            {flags.gifs ? (
              <IconButton
                type="button"
                label="Send a GIF"
                className="size-11 text-xs font-bold"
                onClick={() => setGifOpen(true)}
              >
                GIF
              </IconButton>
            ) : null}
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
              className="bg-surface shadow-soft ring-line-strong focus:ring-pen rounded-paper max-h-32 min-h-11 flex-1 resize-none px-4 py-2.5 text-[15px] focus:ring-2 focus:outline-none"
            />
            <IconButton
              type="submit"
              label="Send"
              tone="accent"
              disabled={!text.trim()}
              className="size-11"
            >
              <PaperPlaneRight size={22} weight="fill" aria-hidden />
            </IconButton>
          </div>
        </form>
      )}
      {flags.gifs ? (
        <GifPicker
          open={gifOpen}
          onOpenChange={setGifOpen}
          demo={flags.gifProvider === "dev"}
          onPick={(gifId) => {
            setGifOpen(false);
            void sendMedia("Sending GIF…", async () => ({ gifId }));
          }}
        />
      ) : null}
      {d?.kind === "DATING" && d.matchId ? (
        <DateIdeas open={ideas} onOpenChange={setIdeas} matchId={d.matchId} />
      ) : null}
      {report ? (
        <ReportSheet
          open
          onOpenChange={(o) => !o && setReport(null)}
          targetType="USER"
          targetId={report.userId}
          name={report.name}
          evidenceMessageIds={report.messageIds}
          onDone={() => (group ? setReport(null) : router.replace("/chats"))}
        />
      ) : null}
      {group && d ? (
        <Sheet
          open={pickReport}
          onOpenChange={setPickReport}
          title="Report a member"
          description="Their recent messages here are included as evidence. They won't know who reported them."
        >
          <ul className="space-y-2">
            {d.members
              .filter((m) => !m.isMe)
              .map((m) => (
                <li key={m.userId}>
                  <button
                    type="button"
                    className="tap bg-surface shadow-soft hover:bg-surface-2 w-full rounded-2xl px-4 text-left font-medium"
                    onClick={() => {
                      setPickReport(false);
                      reportMember(m.userId, m.displayName);
                    }}
                  >
                    {m.displayName}
                  </button>
                </li>
              ))}
          </ul>
        </Sheet>
      ) : null}
      {d?.kind === "DATING" && d.matchId && flags.doubleDates ? (
        <PlanDoubleDate open={planDD} onOpenChange={setPlanDD} matchId={d.matchId} />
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
  const media = !m.deleted && (m.attachments[0] || m.gif);
  const mediaOnly = media && !m.body;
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
              : `${m.mine ? "You" : (names.get(m.senderId ?? "") ?? "They")}: ${
                  m.attachments.length ? "Photo. " : m.gif ? "GIF. " : ""
                }${m.body}. Tap for reactions.`
          }
          className={cn(
            "block text-left text-[15px] leading-snug break-words whitespace-pre-wrap",
            mediaOnly
              ? "focus-visible:ring-pen rounded-paper overflow-hidden focus-visible:ring-2"
              : cn(
                  "rounded-[18px] px-4 py-2.5",
                  m.mine
                    ? "bg-pen-fill text-on-accent rounded-br-[4px]"
                    : "bg-surface shadow-soft rounded-bl-[4px]",
                ),
            m.deleted && "italic opacity-60",
          )}
        >
          {m.replyTo ? (
            <span
              className={cn(
                "mb-1.5 block rounded-[8px] px-2.5 py-1.5 text-xs",
                m.mine ? "text-on-accent bg-black/20" : "bg-surface-2 text-ink-2",
              )}
            >
              {m.replyTo.body}
            </span>
          ) : null}
          {!m.deleted && m.attachments[0] ? (
            <img
              src={m.attachments[0].url}
              alt=""
              width={m.attachments[0].width ?? undefined}
              height={m.attachments[0].height ?? undefined}
              loading="lazy"
              className={cn(
                "block h-auto max-h-80 w-60 max-w-full object-cover",
                mediaOnly ? "rounded-paper" : "-mx-2 -mt-0.5 mb-1 rounded-2xl",
              )}
            />
          ) : null}
          {!m.deleted && m.gif ? (
            <img
              src={m.gif.url}
              alt=""
              loading="lazy"
              className={cn(
                "block h-auto w-52 max-w-full",
                mediaOnly ? "rounded-paper" : "-mx-2 -mt-0.5 mb-1 rounded-2xl",
              )}
            />
          ) : null}
          {m.deleted ? "Message deleted" : m.body}
        </button>
        {m.reactions.length ? (
          <div className={cn("-mt-1.5 flex gap-1", m.mine ? "justify-end pr-2" : "pl-2")}>
            {m.reactions.map((r) => (
              <span
                key={r.emoji}
                className={cn(
                  "bg-surface shadow-soft inline-flex h-7 items-center gap-1 rounded-full px-1.5 text-xs font-semibold ring-1",
                  r.mine ? "ring-pen" : "ring-line",
                )}
              >
                <Reaction emoji={r.emoji} size={18} />
                <span className="sr-only">{REACTION_ART[r.emoji]?.name}</span>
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
      <ArrowBendUpLeft size={18} weight="bold" aria-hidden />
    </button>
  );
}

type GifItem = { id: string; title: string; previewUrl: string; width: number; height: number };
function GifPicker({
  open,
  onOpenChange,
  onPick,
  demo,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (id: string) => void;
  demo: boolean;
}) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const res = useQuery({
    queryKey: ["gifs", term],
    queryFn: () =>
      api<{ items: GifItem[] }>(`/api/gifs${term ? `?q=${encodeURIComponent(term)}` : ""}`),
    enabled: open,
    staleTime: 60_000,
  });
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Send a GIF"
      description={
        demo
          ? "Development GIFs (generated, labelled DEMO). Try “hi”, “lol” or “coffee”."
          : "Search runs through FLAMES, so the GIF service doesn't see who you are."
      }
    >
      <label htmlFor="gif-search" className="sr-only">
        Search GIFs
      </label>
      <input
        id="gif-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search GIFs"
        maxLength={50}
        className="bg-surface shadow-soft ring-line-strong focus:ring-pen mb-3 h-11 w-full rounded-2xl px-4 focus:ring-2 focus:outline-none"
      />
      {res.isLoading ? (
        <LoadingList rows={2} />
      ) : res.error ? (
        <ErrorState error={res.error} onRetry={() => res.refetch()} />
      ) : !res.data?.items.length ? (
        <p className="text-ink-2 py-6 text-center text-sm">No GIFs found.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {res.data.items.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                onClick={() => onPick(g.id)}
                className="focus-visible:ring-pen block w-full overflow-hidden rounded-xl focus-visible:ring-2"
                aria-label={`Send GIF: ${g.title}`}
              >
                <img
                  src={g.previewUrl}
                  alt=""
                  loading="lazy"
                  className="bg-surface-2 aspect-[4/3] w-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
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
      description="Public campus spots, with places you both like first."
    >
      {q.isLoading ? (
        <LoadingList rows={3} />
      ) : (
        <ul className="space-y-2">
          {q.data?.items.map((i) => (
            <li key={i.id} className="bg-surface shadow-soft rounded-2xl p-4">
              <p className="flex items-center gap-2 font-semibold">
                {i.name}{" "}
                {i.shared ? (
                  <span className="text-pen text-xs font-medium">You both like this</span>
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
