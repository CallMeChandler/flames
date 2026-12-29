"use client";
import { BellSlash } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button-class";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { cn } from "@/components/ui/cn";
import { Art } from "@/components/paper/sticker";
import { tiltFor } from "@/components/paper/paper";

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
  DATING: "bg-chart-pink",
  FRIEND: "bg-chart-lilac",
  HANGOUT: "bg-chart-yellow",
  GROUP: "bg-chart-lilac",
  DOUBLE_DATE: "bg-chart-pink",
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
            <Link href="/double-dates" className={buttonClass("secondary", "sm")}>
              Double dates
              {ddPending ? (
                <span className="bg-pen-fill text-on-accent grid min-w-5 place-items-center rounded-full px-1.5 text-xs">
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
            art={<Art name="wave" size={76} />}
            title="Nobody to write to yet"
            body="Chats open when you match in Spark, become friends in Circle, or join a hangout."
          />
        ) : (
          <ul>
            {q.data.items.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/chats/${c.id}`}
                  className={cn(
                    "hover:bg-surface rounded-paper flex items-center gap-3 p-3 transition",
                    c.archived && "opacity-60",
                  )}
                >
                  <span className="relative shrink-0">
                    {c.photoUrl ? (
                      <img
                        src={c.photoUrl}
                        alt=""
                        className="shadow-soft size-[60px] rounded-[5px] border-[3px] border-white object-cover"
                        style={{ rotate: `${tiltFor(c.id, 5)}deg` }}
                      />
                    ) : (
                      <span
                        className={cn(
                          "display text-night shadow-soft grid size-[60px] place-items-center rounded-[5px] text-3xl",
                          KIND_DOT[c.kind],
                        )}
                        style={{ rotate: `${tiltFor(c.id, 5)}deg` }}
                      >
                        {c.title.slice(0, 1)}
                      </span>
                    )}
                    <span
                      className={cn(
                        "ring-bg absolute -right-1 -bottom-1 size-4 rounded-full ring-[3px]",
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
                          : `New ${KIND_LABEL[c.kind]?.toLowerCase()} chat. Say hi`}
                      </span>
                      {c.muted ? (
                        <BellSlash size={16} className="text-ink-3 shrink-0" aria-label="Muted" />
                      ) : null}
                      {c.unread ? (
                        <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-[#bd1230] px-1.5 text-xs font-bold text-white">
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
