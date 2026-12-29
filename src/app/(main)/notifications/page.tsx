"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect } from "react";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { cn } from "@/components/ui/cn";

type N = {
  id: string;
  type: string;
  refId: string | null;
  text: string;
  read: boolean;
  createdAt: string;
};
const HREF: Record<string, (ref: string | null) => string> = {
  NEW_LIKE: () => "/likes",
  NEW_MATCH: (r) => (r ? `/chats/${r}` : "/chats"),
  NEW_MESSAGE: (r) => (r ? `/chats/${r}` : "/chats"),
  FRIEND_REQUEST: () => "/likes",
  FRIEND_ACCEPTED: (r) => (r ? `/chats/${r}` : "/friends"),
  FRIEND_FREE: (r) => (r ? `/hangouts/${r}` : "/hangouts"),
  HANGOUT_UPDATE: (r) => (r ? `/hangouts/${r}` : "/hangouts"),
  CIRCLE_INVITE: () => "/circles",
  DOUBLE_DATE: () => "/double-dates",
  MISSED_CONNECTION: (r) => (r ? `/hangouts/${r}` : "/hangouts"),
  VERIFICATION_UPDATE: () => "/settings/photos",
  SAFETY: () => "/settings",
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ unread: number; items: N[] }>("/api/notifications"),
  });
  useEffect(() => {
    if (q.data?.unread)
      api("/api/notifications", { body: {} }).then(() =>
        setTimeout(() => qc.invalidateQueries({ queryKey: ["notifications"] }), 1500),
      );
  }, [q.data?.unread, qc]);
  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="These never say who or what on your lock screen."
      />
      <div className="px-3">
        {q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState
            title="Nothing new"
            body="Likes, matches, messages and hangout updates show up here."
          />
        ) : (
          <ul>
            {q.data.items.map((n) => (
              <li key={n.id}>
                <Link
                  href={(HREF[n.type] ?? (() => "/"))(n.refId)}
                  className="hover:bg-surface border-line flex items-center gap-3 border-b px-2 py-4"
                >
                  {n.read ? null : (
                    <span className="bg-marker size-2.5 shrink-0 rounded-full" aria-hidden />
                  )}
                  <span className={cn("flex-1", !n.read && "font-semibold")}>{n.text}</span>
                  <time className="text-ink-3 text-xs" dateTime={n.createdAt}>
                    {new Date(n.createdAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                    })}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
