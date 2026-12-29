"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { HANGOUT_CATEGORIES } from "@/lib/validation/domain";

function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function NewHangout() {
  const router = useRouter();
  const toast = useToast();
  const spots = useQuery({
    queryKey: ["hotspots"],
    queryFn: () => api<{ items: { id: string; name: string; isDemo: boolean }[] }>("/api/hotspots"),
  });
  const [f, setF] = useState(() => {
    const start = new Date(Date.now() + 2 * 3600_000);
    start.setMinutes(0, 0, 0);
    return {
      title: "",
      description: "",
      category: "food",
      hotspotId: "",
      startsAt: localInput(start),
      endsAt: localInput(new Date(start.getTime() + 2 * 3600_000)),
      capacity: 6,
      approval: false,
      friendsOnly: false,
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/api/hangouts", {
        body: {
          title: f.title,
          description: f.description,
          category: f.category,
          hotspotId: f.hotspotId,
          startsAt: new Date(f.startsAt).toISOString(),
          endsAt: new Date(f.endsAt).toISOString(),
          capacity: Number(f.capacity),
          joinPolicy: f.approval ? "APPROVAL" : "OPEN",
          visibility: f.friendsOnly ? "FRIENDS" : "MEMBERS",
        },
      });
      toast("Hangout posted", "success");
      router.replace(`/hangouts/${r.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <PageHeader
        title="Host a hangout"
        subtitle="Public campus spots only. Keep it simple and safe."
      />
      <form onSubmit={submit} className="space-y-5 px-5 pb-10" noValidate>
        <Field label="What's the plan?">
          {(p) => (
            <Input
              {...p}
              value={f.title}
              maxLength={60}
              onChange={(e) => setF({ ...f, title: e.target.value })}
              placeholder="Sunset chai + sketching"
            />
          )}
        </Field>
        <Field
          label="Details"
          hint="What to bring, who it's for. No plans around drugs or alcohol."
        >
          {(p) => (
            <Textarea
              {...p}
              value={f.description}
              maxLength={500}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            {(p) => (
              <Select
                {...p}
                value={f.category}
                onChange={(e) => setF({ ...f, category: e.target.value })}
              >
                {HANGOUT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Spots (incl. you)">
            {(p) => (
              <Input
                {...p}
                type="number"
                min={2}
                max={50}
                value={f.capacity}
                onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })}
              />
            )}
          </Field>
        </div>
        <Field label="Where">
          {(p) => (
            <Select
              {...p}
              value={f.hotspotId}
              onChange={(e) => setF({ ...f, hotspotId: e.target.value })}
            >
              <option value="">Choose a campus spot…</option>
              {spots.data?.items.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts">
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={f.startsAt}
                onChange={(e) => setF({ ...f, startsAt: e.target.value })}
              />
            )}
          </Field>
          <Field label="Ends">
            {(p) => (
              <Input
                {...p}
                type="datetime-local"
                value={f.endsAt}
                onChange={(e) => setF({ ...f, endsAt: e.target.value })}
              />
            )}
          </Field>
        </div>
        <div className="divide-line bg-surface shadow-soft rounded-paper divide-y px-4">
          <Toggle
            checked={f.approval}
            onChange={(v) => setF({ ...f, approval: v })}
            label="Approve requests"
            description="People ask to join and you decide."
          />
          <Toggle
            checked={f.friendsOnly}
            onChange={(v) => setF({ ...f, friendsOnly: v })}
            label="Friends only"
            description="Only your Circle friends can see it."
          />
        </div>
        {error ? (
          <p role="alert" className="text-danger-ink text-sm font-medium">
            {error}
          </p>
        ) : null}
        <Button
          type="submit"
          variant="hangout"
          size="lg"
          block
          loading={busy}
          disabled={!f.title || !f.hotspotId || f.description.length < 10}
        >
          Post hangout
        </Button>
      </form>
    </div>
  );
}
