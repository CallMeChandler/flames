"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { DoubleDateCard, type DoubleDateItem } from "@/components/dating/double-date";

export default function DoubleDatesPage() {
  const q = useQuery({
    queryKey: ["double-dates"],
    queryFn: () => api<{ items: DoubleDateItem[] }>("/api/double-dates"),
  });
  return (
    <div>
      <PageHeader
        eyebrow="Spark"
        title="Double dates"
        subtitle="Two matches, one plan. Everyone has to say yes, and you can call it off any time."
      />
      <div className="space-y-3 px-3">
        {q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState
            title="No double dates yet"
            body="Open a chat with a match and choose “Plan a double date” from the ⋯ menu."
          />
        ) : (
          q.data.items.map((d) => <DoubleDateCard key={d.id} d={d} />)
        )}
      </div>
    </div>
  );
}
