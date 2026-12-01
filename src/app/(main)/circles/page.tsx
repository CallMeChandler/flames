"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Chip, DemoBadge } from "@/components/ui/chip";
import { Field, Input, Textarea, Toggle } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

type C = {
  id: string;
  name: string;
  description: string;
  visibility: string;
  interest: string | null;
  memberCount: number;
  myStatus: string | null;
  isDemo: boolean;
};

export default function CirclesPage() {
  const q = useQuery({ queryKey: ["circles"], queryFn: () => api<{ items: C[] }>("/api/circles") });
  const qc = useQueryClient();
  const toast = useToast();
  const [create, setCreate] = useState(false);
  const [f, setF] = useState({ name: "", description: "", inviteOnly: false });
  async function act(id: string, action: "join" | "leave") {
    try {
      await api(`/api/circles/${id}/${action}`, { body: {} });
      qc.invalidateQueries({ queryKey: ["circles"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      toast(action === "join" ? "Joined — find the group chat in Chats" : "Left circle", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    }
  }
  async function submit() {
    try {
      await api("/api/circles", {
        body: {
          name: f.name,
          description: f.description,
          visibility: f.inviteOnly ? "INVITE_ONLY" : "OPEN",
        },
      });
      setCreate(false);
      setF({ name: "", description: "", inviteOnly: false });
      qc.invalidateQueries({ queryKey: ["circles"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't create", "error");
    }
  }
  return (
    <div>
      <PageHeader
        eyebrow="Circle"
        title="Interest circles"
        subtitle="Group chats around shared interests."
        right={
          <Button variant="circle" onClick={() => setCreate(true)}>
            New
          </Button>
        }
      />
      <div className="space-y-3 px-3">
        {q.isLoading ? (
          <LoadingList />
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data?.items.length ? (
          <EmptyState title="No circles yet" body="Start one around something you love." />
        ) : (
          q.data.items.map((c) => (
            <article key={c.id} className="bg-surface ring-line rounded-[22px] p-5 ring-1">
              <div className="flex items-center gap-2">
                {c.interest ? <Chip tone="circle">{c.interest}</Chip> : null}
                {c.visibility === "INVITE_ONLY" ? <Chip>Invite only</Chip> : null}
                {c.isDemo ? <DemoBadge /> : null}
              </div>
              <h2 className="display mt-2 text-2xl font-semibold">{c.name}</h2>
              <p className="text-ink-2 mt-1">{c.description}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-ink-3 text-sm">{c.memberCount} members</span>
                {c.myStatus === "ACTIVE" ? (
                  <Button size="sm" variant="secondary" onClick={() => act(c.id, "leave")}>
                    Leave
                  </Button>
                ) : c.myStatus === "INVITED" ? (
                  <Button size="sm" variant="circle" onClick={() => act(c.id, "join")}>
                    Accept invite
                  </Button>
                ) : c.visibility === "OPEN" && c.myStatus !== "REMOVED" ? (
                  <Button size="sm" variant="circle" onClick={() => act(c.id, "join")}>
                    Join
                  </Button>
                ) : null}
              </div>
            </article>
          ))
        )}
      </div>
      <Sheet open={create} onOpenChange={setCreate} title="Start a circle">
        <div className="space-y-4">
          <Field label="Name">
            {(p) => (
              <Input
                {...p}
                maxLength={40}
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="What's it about?">
            {(p) => (
              <Textarea
                {...p}
                maxLength={280}
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
              />
            )}
          </Field>
          <Toggle
            checked={f.inviteOnly}
            onChange={(v) => setF({ ...f, inviteOnly: v })}
            label="Invite only"
            description="Only friends you invite can join."
          />
          <Button
            variant="circle"
            block
            size="lg"
            disabled={f.name.length < 3 || f.description.length < 10}
            onClick={submit}
          >
            Create circle
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
