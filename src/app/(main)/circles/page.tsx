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
import { ReportSheet } from "@/components/social/report-sheet";

type C = {
  id: string;
  name: string;
  description: string;
  visibility: string;
  interest: string | null;
  memberCount: number;
  myStatus: string | null;
  isOwner: boolean;
  isDemo: boolean;
};

type Candidate = {
  profile: { userId: string; displayName: string; photoUrl: string | null };
  state: "MEMBER" | "INVITED" | "UNAVAILABLE" | "CAN_INVITE";
};

function InviteSheet({ circle, onClose }: { circle: C | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["circle-invitees", circle?.id],
    queryFn: () => api<{ items: Candidate[] }>(`/api/circles/${circle!.id}/invitees`),
    enabled: !!circle,
  });
  const [busy, setBusy] = useState<string | null>(null);
  async function invite(userId: string) {
    setBusy(userId);
    try {
      await api(`/api/circles/${circle!.id}/invite`, { body: { userId } });
      toast("Invite sent", "success");
      qc.invalidateQueries({ queryKey: ["circle-invitees", circle!.id] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't invite", "error");
    } finally {
      setBusy(null);
    }
  }
  const label = { MEMBER: "Member", INVITED: "Invited", UNAVAILABLE: "Unavailable" } as const;
  return (
    <Sheet
      open={!!circle}
      onOpenChange={(o) => (o ? null : onClose())}
      title={`Invite to ${circle?.name ?? ""}`}
      description="You can invite people who are already your friends. They'll get a notification and can accept or decline."
    >
      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.items.length ? (
        <EmptyState
          title="No friends to invite yet"
          body="Add friends from Friends in Discover, then invite them here."
        />
      ) : (
        <ul className="space-y-2">
          {q.data.items.map((c) => (
            <li
              key={c.profile.userId}
              className="bg-surface shadow-soft flex items-center gap-3 rounded-2xl p-3"
            >
              {c.profile.photoUrl ? (
                <img
                  src={c.profile.photoUrl}
                  alt=""
                  className="size-10 rounded-full object-cover"
                />
              ) : (
                <span className="bg-surface-2 size-10 rounded-full" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate font-medium">{c.profile.displayName}</span>
              {c.state === "CAN_INVITE" ? (
                <Button
                  size="sm"
                  variant="circle"
                  loading={busy === c.profile.userId}
                  onClick={() => invite(c.profile.userId)}
                  aria-label={`Invite ${c.profile.displayName}`}
                >
                  Invite
                </Button>
              ) : (
                <span className="text-ink-3 text-sm">{label[c.state]}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

export default function CirclesPage() {
  const q = useQuery({ queryKey: ["circles"], queryFn: () => api<{ items: C[] }>("/api/circles") });
  const qc = useQueryClient();
  const toast = useToast();
  const [create, setCreate] = useState(false);
  const [inviting, setInviting] = useState<C | null>(null);
  const [reporting, setReporting] = useState<C | null>(null);
  const [f, setF] = useState({ name: "", description: "", inviteOnly: false });
  async function act(id: string, action: "join" | "leave") {
    try {
      await api(`/api/circles/${id}/${action}`, { body: {} });
      qc.invalidateQueries({ queryKey: ["circles"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      toast(action === "join" ? "You're in. The group chat is in Chats" : "Left circle", "success");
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
            <article key={c.id} className="bg-surface shadow-soft rounded-paper p-5">
              <div className="flex items-center gap-2">
                {c.interest ? <Chip tone="circle">{c.interest}</Chip> : null}
                {c.visibility === "INVITE_ONLY" ? <Chip>Invite only</Chip> : null}
                {c.isDemo ? <DemoBadge /> : null}
              </div>
              <h2 className="display mt-2 text-2xl">{c.name}</h2>
              <p className="text-ink-2 mt-1">{c.description}</p>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-ink-3 text-sm">
                  {c.memberCount} {c.memberCount === 1 ? "member" : "members"}
                </span>
                <div className="flex flex-wrap justify-end gap-2">
                  {!c.isOwner ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setReporting(c)}
                      aria-label={`Report ${c.name}`}
                    >
                      Report
                    </Button>
                  ) : null}
                  {c.isOwner ? (
                    <Button size="sm" variant="circle" onClick={() => setInviting(c)}>
                      Invite friends
                    </Button>
                  ) : c.myStatus === "ACTIVE" ? (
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
                  {c.myStatus === "INVITED" ? (
                    <Button size="sm" variant="ghost" onClick={() => act(c.id, "leave")}>
                      Decline
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
          ))
        )}
      </div>
      <InviteSheet circle={inviting} onClose={() => setInviting(null)} />
      {reporting ? (
        <ReportSheet
          open
          onOpenChange={(o) => (o ? null : setReporting(null))}
          targetType="CIRCLE"
          targetId={reporting.id}
          name={reporting.name}
          onDone={() => setReporting(null)}
        />
      ) : null}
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
