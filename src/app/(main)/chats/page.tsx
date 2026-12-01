"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { cn } from "@/components/ui/cn";

type Convo = {
  id: string;
  kind: string;
  title: string;
  photoUrl: string | null;
  unread: number;
  muted: boolean;
  archived: boolean;
  lastMessage: { body: string; at: string; mine: boolean } | null;
};
const KIND_DOT: Record<string, string> = {
  DATING: "bg-coral",
  FRIEND: "bg-violet",
  HANGOUT: "bg-amber",
  GROUP: "bg-violet",
  DOUBLE_DATE: "bg-coral",
};
const KIND_LABEL: Record<string, string> = {
  DATING: "Spark",
  FRIEND: "Friend",
  HANGOUT: "Hangout",
  GROUP: "Circle",
  DOUBLE_DATE: "Double date",
};

function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function ChatsPage() {
  const q = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<{ items: Convo[] }>("/api/conversations"),
  });
  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<{ flags: { doubleDates?: boolean } }>("/api/catalog"),
    staleTime: 5 * 60_000,
  });
  const dd = useQuery({
    queryKey: ["double-dates"],
    queryFn: () => api<{ items: { needsMyAnswer: boolean }[] }>("/api/double-dates"),
    enabled: !!catalog.data?.flags.doubleDates,
  });
  const ddPending = dd.data?.items.filter((d) => d.needsMyAnswer).length ?? 0;
  return (
    <div>
      <PageHeader
        title="Chats"
        right={
          catalog.data?.flags.doubleDates ? (
            <Link
              href="/double-dates"
              className="tap bg-surface ring-line-strong hover:bg-surface-2 inline-flex items-center gap-2 rounded-xl px-3.5 text-sm font-medium ring-1"
            >
              Double dates
              {ddPending ? (
                <span className="bg-coral-fill text-on-accent grid min-w-5 place-items-center rounded-full px-1.5 text-xs">
                  <span className="sr-only">, </span>
                  {ddPending}
                  <span className="sr-only"> waiting for you</span>
                </span>
              ) : null}
            </Link>
          ) : null
        }
      />
      <div className="px-3">
        {q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState
            title="No conversations yet"
            body="Chats open when you match in Spark, become friends in Circle, or join a hangout."
          />
        ) : (
          <ul>
            {q.data.items.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/chats/${c.id}`}
                  className={cn(
                    "hover:bg-surface flex items-center gap-3 rounded-[20px] p-3 transition",
                    c.archived && "opacity-60",
                  )}
                >
                  <span className="relative shrink-0">
                    {c.photoUrl ? (
                      <img src={c.photoUrl} alt="" className="size-14 rounded-2xl object-cover" />
                    ) : (
                      <span className="display bg-surface-2 grid size-14 place-items-center rounded-2xl text-xl font-semibold">
                        {c.title.slice(0, 1)}
                      </span>
                    )}
                    <span
                      className={cn(
                        "ring-bg absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full ring-2",
                        KIND_DOT[c.kind],
                      )}
                      aria-hidden
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "truncate text-[16px]",
                          c.unread ? "font-bold" : "font-semibold",
                        )}
                      >
                        {c.title}
                      </span>
                      {c.lastMessage ? (
                        <span className="text-ink-3 shrink-0 text-xs">{ago(c.lastMessage.at)}</span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn("truncate text-sm", c.unread ? "text-ink" : "text-ink-2")}
                      >
                        {c.lastMessage
                          ? `${c.lastMessage.mine ? "You: " : ""}${c.lastMessage.body}`
                          : `New ${KIND_LABEL[c.kind]?.toLowerCase()} chat — say hi`}
                      </span>
                      {c.muted ? (
                        <span className="text-ink-3 text-xs" aria-label="Muted">
                          🔕
                        </span>
                      ) : null}
                      {c.unread ? (
                        <span className="bg-coral-fill text-on-accent ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold">
                          {c.unread}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
