"use client";
import { buttonClass } from "@/components/ui/button-class";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";

type F = {
  id: string;
  conversationId: string | null;
  profile: { userId: string; displayName: string; photoUrl: string | null };
};

export default function FriendsPage() {
  const q = useQuery({ queryKey: ["friends"], queryFn: () => api<{ items: F[] }>("/api/friends") });
  return (
    <div>
      <PageHeader title="Friends" />
      <div className="px-3">
        {q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState
            title="No friends yet"
            body="Send a friend request from Circle discovery."
            action={
              <Link href="/discover" className={buttonClass("circle", "md")}>
                Discover in Circle
              </Link>
            }
          />
        ) : (
          <ul className="space-y-1">
            {q.data.items.map((f) => (
              <li key={f.id}>
                <Link
                  href={f.conversationId ? `/chats/${f.conversationId}` : "#"}
                  className="hover:bg-surface flex items-center gap-3 rounded-2xl p-3"
                >
                  {}
                  {f.profile.photoUrl ? (
                    <img
                      src={f.profile.photoUrl}
                      alt=""
                      className="size-12 rounded-2xl object-cover"
                    />
                  ) : (
                    <span className="bg-surface-2 size-12 rounded-2xl" />
                  )}
                  <span className="flex-1 font-semibold">{f.profile.displayName}</span>
                  <span className="text-violet-ink text-sm">Message</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
