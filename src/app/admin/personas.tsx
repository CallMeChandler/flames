"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { DemoBadge } from "@/components/ui/chip";
import { EmptyState, ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";

type Persona = {
  userId: string;
  displayName: string;
  age: number;
  gender: string;
  modes: string[];
  photoUrl: string | null;
  likedTarget: boolean;
  likedByTarget: string | null;
  requestedTarget: boolean;
  requestedByTarget: string | null;
  conversation: { id: string; kind: "match" | "friend" } | null;
};
type Data = {
  targets: { userId: string; displayName: string; isYou: boolean }[];
  target: string | null;
  items: Persona[];
};
type Msg = { id: string; body: string; mine: boolean; createdAt: string };

/**
 * Staff test personas: act as synthetic DEMO profiles toward a staff account, through the same
 * code paths members use. Off unless STAFF_TEST_PERSONAS=true; ADMIN only; audited.
 */
export function Personas() {
  const [target, setTarget] = useState<string | null>(null);
  const [chat, setChat] = useState<Persona | null>(null);
  const q = useQuery({
    queryKey: ["admin-personas", target],
    queryFn: () =>
      api<Data>(`/api/admin/personas${target ? `?target=${encodeURIComponent(target)}` : ""}`),
  });
  const t = target ?? q.data?.target ?? null;
  const targetName = q.data?.targets.find((x) => x.userId === t);

  return (
    <>
      <header className="mb-6">
        <h1 className="display text-3xl font-semibold">Test personas</h1>
        <p className="text-ink-2 mt-1 max-w-2xl">
          Synthetic DEMO profiles for trying likes, matches and chat yourself. Only staff accounts
          can see them, and they can only interact with staff, never with real members. Every action
          is audit-logged.
        </p>
      </header>
      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        (q.error as { code?: string }).code === "NOT_FOUND" ? (
          <EmptyState
            title="Test personas are off"
            body="Set STAFF_TEST_PERSONAS=true for this environment, redeploy, then run `pnpm personas seed` against its database."
          />
        ) : (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        )
      ) : !q.data?.targets.length ? (
        <EmptyState
          title="No staff account to test with"
          body="Finish onboarding with a staff account first. Personas only interact with staff."
        />
      ) : (
        <>
          <div className="mb-6 max-w-xs">
            <Field label="Acting toward">
              {(p) => (
                <Select {...p} value={t ?? ""} onChange={(e) => setTarget(e.target.value)}>
                  {q.data!.targets.map((x) => (
                    <option key={x.userId} value={x.userId}>
                      {x.displayName}
                      {x.isYou ? " (you)" : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {q.data.items.length === 0 ? (
            <EmptyState
              title="No personas yet"
              body="Run `pnpm personas seed` against this database to create them."
            />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {q.data.items.map((p, i) => (
                <motion.li
                  key={p.userId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.3) }}
                >
                  <PersonaCard
                    p={p}
                    target={t!}
                    targetName={targetName?.isYou ? "you" : (targetName?.displayName ?? "them")}
                    onChat={() => setChat(p)}
                  />
                </motion.li>
              ))}
            </ul>
          )}
        </>
      )}
      <AnimatePresence>
        {chat && t ? (
          <ChatPanel key={chat.userId} persona={chat} target={t} onClose={() => setChat(null)} />
        ) : null}
      </AnimatePresence>
    </>
  );
}

function PersonaCard({
  p,
  target,
  targetName,
  onChat,
}: {
  p: Persona;
  target: string;
  targetName: string;
  onChat: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  async function act(action: string, extra: Record<string, unknown> = {}, done?: string) {
    setBusy(action);
    try {
      const r = await api<{ status?: string }>("/api/admin/personas", {
        body: { action, personaId: p.userId, targetId: target, ...extra },
      });
      toast(
        r.status === "matched"
          ? `${p.displayName} and ${targetName} matched`
          : r.status === "friends"
            ? `${p.displayName} and ${targetName} are friends`
            : (done ?? "Done"),
        "success",
      );
      setComment("");
      await qc.invalidateQueries({ queryKey: ["admin-personas"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work", "error");
    } finally {
      setBusy(null);
    }
  }
  const spark = p.modes.includes("SPARK");
  const circle = p.modes.includes("CIRCLE");
  const state = p.conversation
    ? p.conversation.kind === "match"
      ? "Matched"
      : "Friends"
    : p.likedByTarget
      ? `${cap(targetName)} liked them`
      : p.likedTarget
        ? `Liked ${targetName}`
        : p.requestedByTarget
          ? `${cap(targetName)} sent a request`
          : p.requestedTarget
            ? `Requested ${targetName}`
            : null;
  return (
    <article className="bg-surface ring-line flex h-full gap-4 rounded-[22px] p-4 ring-1">
      <div className="bg-surface-2 size-24 shrink-0 overflow-hidden rounded-2xl">
        {p.photoUrl ? <img src={p.photoUrl} alt="" className="size-full object-cover" /> : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate font-semibold">
            {p.displayName}, {p.age}
          </h2>
          <DemoBadge />
        </div>
        <p className="text-ink-3 text-xs">
          {p.gender.toLowerCase()} · {p.modes.map((m) => m.toLowerCase()).join(", ")}
        </p>
        {state ? (
          <p className="text-coral-ink text-sm font-medium" role="status">
            {state}
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {p.conversation ? (
            <Button size="sm" onClick={onChat}>
              Chat as {p.displayName}
            </Button>
          ) : null}
          {!p.conversation && spark && p.likedByTarget ? (
            <Button size="sm" loading={busy === "accept_like"} onClick={() => act("accept_like")}>
              Like back (match)
            </Button>
          ) : null}
          {!p.conversation && spark && !p.likedTarget && !p.likedByTarget ? (
            <form
              className="flex w-full flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void act("like", { comment: comment.trim() || undefined }, "Like sent");
              }}
            >
              <Input
                aria-label={`Comment from ${p.displayName} (optional)`}
                placeholder="Comment (optional)"
                value={comment}
                maxLength={140}
                onChange={(e) => setComment(e.target.value)}
                className="h-10 text-sm"
              />
              <Button
                size="sm"
                type="submit"
                loading={busy === "like"}
                aria-label={`Send like as ${p.displayName}`}
              >
                Send like
              </Button>
            </form>
          ) : null}
          {!p.conversation && circle && p.requestedByTarget ? (
            <Button
              size="sm"
              variant="circle"
              loading={busy === "accept_friend"}
              onClick={() => act("accept_friend")}
            >
              Accept friend request
            </Button>
          ) : null}
          {!p.conversation && circle && !p.requestedTarget && !p.requestedByTarget ? (
            <Button
              size="sm"
              variant="secondary"
              loading={busy === "friend_request"}
              onClick={() => act("friend_request", {}, "Friend request sent")}
            >
              Friend request
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function ChatPanel({
  persona,
  target,
  onClose,
}: {
  persona: Persona;
  target: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ["admin-persona-thread", persona.userId, target],
    queryFn: () =>
      api<{ messages: Msg[] }>(
        `/api/admin/personas/thread?persona=${encodeURIComponent(persona.userId)}&target=${encodeURIComponent(target)}`,
      ),
    refetchInterval: 3000,
  });
  const count = q.data?.messages.length ?? 0;
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [count]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      await api("/api/admin/personas", {
        body: {
          action: "message",
          personaId: persona.userId,
          targetId: target,
          body,
          clientMessageId: `persona-${crypto.randomUUID()}`,
        },
      });
      setText("");
      await q.refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't send", "error");
    } finally {
      setSending(false);
    }
  }
  return (
    <motion.aside
      role="dialog"
      aria-label={`Chat as ${persona.displayName}`}
      className="bg-bg shadow-lift ring-line fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col ring-1"
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", stiffness: 380, damping: 38 }}
    >
      <header className="border-line flex items-center gap-3 border-b p-4">
        <div className="bg-surface-2 size-10 overflow-hidden rounded-full">
          {persona.photoUrl ? (
            <img src={persona.photoUrl} alt="" className="size-full object-cover" />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">Chatting as {persona.displayName}</p>
          <p className="text-ink-3 text-xs">Messages arrive in the real chat, live.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {q.isLoading ? <LoadingList rows={3} /> : null}
        {q.data?.messages.length === 0 ? (
          <p className="text-ink-3 py-10 text-center text-sm">No messages yet. Say hi.</p>
        ) : null}
        {q.data?.messages.map((m) => (
          <motion.div
            key={m.id}
            layout
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className={cn("flex", m.mine ? "justify-end" : "justify-start")}
          >
            <p
              className={cn(
                "max-w-[80%] rounded-[20px] px-4 py-2.5 text-[15px] whitespace-pre-wrap",
                m.mine
                  ? "bg-coral-fill text-on-accent rounded-br-md"
                  : "bg-surface ring-line rounded-bl-md ring-1",
              )}
            >
              <span className="sr-only">{m.mine ? `${persona.displayName}: ` : "Them: "}</span>
              {m.body}
            </p>
          </motion.div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="border-line flex gap-2 border-t p-3">
        <Input
          aria-label={`Message as ${persona.displayName}`}
          placeholder={`Message as ${persona.displayName}…`}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" loading={sending} disabled={!text.trim()}>
          Send
        </Button>
      </form>
    </motion.aside>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
