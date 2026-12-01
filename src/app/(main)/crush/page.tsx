"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";

type Mini = { userId: string; displayName: string; photoUrl: string | null };
type List = { max: number; items: { id: string; profile: Mini }[] };

export default function CrushPage() {
  const q = useQuery({ queryKey: ["crushes"], queryFn: () => api<List>("/api/crushes") });
  const [term, setTerm] = useState("");
  const deferred = useDeferredValue(term);
  const search = useQuery({
    queryKey: ["crush-search", deferred],
    queryFn: () => api<{ items: Mini[] }>(`/api/crushes/search?q=${encodeURIComponent(deferred)}`),
    enabled: deferred.trim().length >= 2,
  });
  const toast = useToast();
  const qc = useQueryClient();
  const full = !!q.data && q.data.items.length >= q.data.max;

  async function add(m: Mini) {
    try {
      const r = await api<{ status: string }>("/api/crushes", { body: { targetId: m.userId } });
      setTerm("");
      qc.invalidateQueries({ queryKey: ["crushes"] });
      if (r.status === "matched") qc.invalidateQueries({ queryKey: ["reveals"] });
      else toast(`${m.displayName} added. They won't be told.`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't add", "error");
    }
  }
  async function remove(id: string) {
    await api(`/api/crushes/${id}`, { method: "DELETE" }).catch(() =>
      toast("Couldn't remove", "error"),
    );
    qc.invalidateQueries({ queryKey: ["crushes"] });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Private"
        title="Crush list"
        subtitle="Add up to five people. If someone on your list adds you too, you'll both find out at the same moment. Otherwise, nobody ever knows."
      />
      <div className="space-y-5 px-5">
        <Card className="text-ink-2 text-sm">
          No alerts, hints or counts are ever sent. Removing someone is silent too. Search only
          shows people you can already see in Spark.
        </Card>
        <div>
          <label htmlFor="crush-search" className="mb-1.5 block text-sm font-medium">
            Find someone
          </label>
          <Input
            id="crush-search"
            placeholder={full ? "Your list is full" : "Search by first name"}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            disabled={full}
            autoComplete="off"
          />
          {search.data?.items.length ? (
            <ul className="bg-surface ring-line mt-2 overflow-hidden rounded-2xl ring-1">
              {search.data.items.map((m) => (
                <li
                  key={m.userId}
                  className="border-line flex items-center gap-3 border-b p-2 last:border-0"
                >
                  {}
                  {m.photoUrl ? (
                    <img src={m.photoUrl} alt="" className="size-10 rounded-xl object-cover" />
                  ) : (
                    <span className="bg-surface-2 size-10 rounded-xl" />
                  )}
                  <span className="flex-1 font-medium">{m.displayName}</span>
                  <Button size="sm" onClick={() => add(m)}>
                    Add
                  </Button>
                </li>
              ))}
            </ul>
          ) : deferred.length >= 2 && search.isFetched ? (
            <p className="text-ink-3 mt-2 text-sm">No one found.</p>
          ) : null}
        </div>
        {q.isLoading ? (
          <LoadingList rows={2} />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data!.items.length === 0 ? (
          <EmptyState
            title="Your list is empty"
            body="You can also add someone from the ⋯ menu on their profile."
          />
        ) : (
          <section>
            <h2 className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase">
              {q.data!.items.length} of {q.data!.max}
            </h2>
            <ul className="space-y-2">
              <AnimatePresence>
                {q.data!.items.map((c) => (
                  <motion.li
                    key={c.id}
                    layout
                    exit={{ opacity: 0, x: -20 }}
                    className="bg-surface ring-line flex items-center gap-3 rounded-[22px] p-3 ring-1"
                  >
                    {}
                    {c.profile.photoUrl ? (
                      <img
                        src={c.profile.photoUrl}
                        alt=""
                        className="size-14 rounded-2xl object-cover"
                      />
                    ) : null}
                    <span className="flex-1 font-semibold">{c.profile.displayName}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => remove(c.id)}
                      aria-label={`Remove ${c.profile.displayName} from crush list`}
                    >
                      Remove
                    </Button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
