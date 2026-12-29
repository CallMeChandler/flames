"use client";
import { MapPin, MapPinLine } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CampusMap, isPinned, type Spot } from "@/components/hangouts/campus-map";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client/api";

type Hotspot = Spot & {
  slug: string;
  aliases: string[];
  description: string;
  accessibilityNotes: string | null;
};
type Draft = Omit<Hotspot, "id" | "isDemo"> & { id: string | null };
const EMPTY: Draft = {
  id: null,
  slug: "",
  name: "",
  aliases: [],
  category: "food",
  description: "",
  accessibilityNotes: null,
  mapX: null,
  mapY: null,
};
const slugify = (n: string) =>
  n
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

/** The list of campus spots. Pick one, then click the map to say where it is. */
export function Hotspots() {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const [f, setF] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ["hotspots"],
    queryFn: () => api<{ items: Hotspot[] }>("/api/hotspots"),
  });
  const items = list.data?.items ?? [];
  const missing = items.filter((h) => !isPinned(h)).length;

  async function save(active: boolean) {
    setBusy(true);
    try {
      const { id: _id, ...body } = f;
      await api("/api/admin/hotspots", {
        body: { ...body, slug: f.slug || slugify(f.name), active },
      });
      toast(active ? `${f.name} saved` : `${f.name} removed`, "success");
      setF(EMPTY);
      await qc.invalidateQueries({ queryKey: ["hotspots"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't save. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    const ok = await confirm({
      title: `Remove ${f.name}?`,
      body: "Nobody can pick it for new hangouts. Existing hangouts there stay up.",
      action: "Remove",
      danger: true,
    });
    if (ok) await save(false);
  }

  if (list.isLoading) return <LoadingList />;
  if (list.error) return <ErrorState error={list.error} onRetry={() => list.refetch()} />;
  // The pin being placed moves as you click, before it's saved.
  const draft: Spot = {
    id: f.id ?? "new",
    name: f.name || "New spot",
    category: f.category,
    mapX: f.mapX,
    mapY: f.mapY,
    isDemo: false,
  };
  return (
    <>
      <header className="mb-6">
        <h1 className="display text-4xl">Hotspots</h1>
        <p className="text-ink-2 mt-1 max-w-2xl">
          Public places people can meet at.{" "}
          {missing
            ? `${missing} ${missing === 1 ? "isn't" : "aren't"} on the map yet. Pick one, then click where it is.`
            : "Pick one to move or edit it."}
        </p>
      </header>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,460px)_1fr]">
        <CampusMap
          spots={[...items.filter((h) => h.id !== f.id), draft]}
          selected={draft.id}
          onSelect={() => {}}
          onPlace={(mapX, mapY) => setF((d) => ({ ...d, mapX, mapY }))}
        />
        <div className="space-y-6">
          <ul className="flex flex-wrap gap-2" aria-label="Spots">
            {items.map((h) => {
              const I = isPinned(h) ? MapPin : MapPinLine;
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    aria-pressed={f.id === h.id}
                    onClick={() => setF(f.id === h.id ? EMPTY : { ...h })}
                    className={cn(
                      "tap inline-flex items-center gap-1.5 rounded-full px-4 text-sm font-medium",
                      f.id === h.id
                        ? "bg-ink text-bg"
                        : isPinned(h)
                          ? "bg-surface ring-line-strong ring-1"
                          : "on-paper bg-chart-yellow",
                    )}
                  >
                    <I size={17} weight="bold" aria-hidden />
                    {h.name}
                    {isPinned(h) ? null : <span className="sr-only">, not on the map yet</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="bg-surface shadow-soft rounded-paper space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void save(true);
            }}
          >
            <h2 className="text-lg font-semibold">{f.id ? `Edit ${f.name}` : "Add a spot"}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                {(p) => (
                  <Input
                    {...p}
                    value={f.name}
                    maxLength={60}
                    onChange={(e) => setF({ ...f, name: e.target.value })}
                  />
                )}
              </Field>
              <Field label="Kind">
                {(p) => (
                  <Select
                    {...p}
                    value={f.category}
                    onChange={(e) => setF({ ...f, category: e.target.value })}
                  >
                    <option value="food">Food and chilling</option>
                    <option value="outdoors">Outdoors</option>
                    <option value="sports">Sports</option>
                    {["food", "outdoors", "sports"].includes(f.category) ? null : (
                      <option value={f.category}>{f.category}</option>
                    )}
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Description" hint="At least 10 characters.">
              {(p) => (
                <Textarea
                  {...p}
                  value={f.description}
                  maxLength={400}
                  onChange={(e) => setF({ ...f, description: e.target.value })}
                />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-4">
              {(["mapX", "mapY"] as const).map((k) => (
                <Field key={k} label={k === "mapX" ? "Across (0 to 1000)" : "Down (0 to 1000)"}>
                  {(p) => (
                    <Input
                      {...p}
                      type="number"
                      min={0}
                      max={1000}
                      value={f[k] ?? ""}
                      onChange={(e) =>
                        setF({ ...f, [k]: e.target.value === "" ? null : Number(e.target.value) })
                      }
                    />
                  )}
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                loading={busy}
                disabled={f.name.trim().length < 2 || f.description.trim().length < 10}
              >
                Save spot
              </Button>
              {f.id ? (
                <Button type="button" variant="secondary" disabled={busy} onClick={remove}>
                  Remove
                </Button>
              ) : null}
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
