"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Logo } from "@/components/brand/mark";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { DemoBadge } from "@/components/ui/chip";
import { EmptyState, ErrorState, LoadingList } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";

const TABS = [
  ["reports", "Report queue"],
  ["photos", "Photo review"],
  ["eligibility", "Eligibility"],
  ["users", "User lookup"],
  ["appeals", "Appeals"],
  ["hotspots", "Hotspots"],
  ["audit", "Audit log"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function Admin() {
  const [tab, setTab] = useState<Tab>("reports");
  return (
    <div className="grid min-h-dvh md:grid-cols-[240px_1fr]">
      <aside className="border-line bg-surface border-b p-5 md:border-r md:border-b-0">
        <Link href="/app">
          <Logo size={24} />
        </Link>
        <p className="text-ink-3 mt-2 text-xs font-semibold tracking-[0.14em] uppercase">
          Trust & safety
        </p>
        <nav className="mt-6 flex gap-1 overflow-x-auto md:flex-col" aria-label="Admin sections">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              aria-current={tab === k ? "page" : undefined}
              className={cn(
                "tap rounded-xl px-3 text-left text-sm font-medium whitespace-nowrap",
                tab === k ? "bg-ink text-bg" : "hover:bg-surface-2",
              )}
            >
              {l}
            </button>
          ))}
        </nav>
        <p className="text-ink-3 mt-8 hidden text-xs md:block">
          Every view and action here is audit-logged. Private messages and biometric data are not
          accessible.
        </p>
      </aside>
      <main id="main" className="min-w-0 p-6 md:p-10">
        {tab === "reports" && <Reports />}
        {tab === "photos" && <Photos />}
        {tab === "eligibility" && <Eligibility />}
        {tab === "users" && <Users />}
        {tab === "appeals" && <Appeals />}
        {tab === "hotspots" && <Hotspots />}
        {tab === "audit" && <Audit />}
      </main>
    </div>
  );
}

function H({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mb-6">
      <h1 className="display text-3xl font-semibold">{title}</h1>
      {sub ? <p className="text-ink-2 mt-1">{sub}</p> : null}
    </header>
  );
}

type Report = {
  id: string;
  targetType: string;
  targetId: string;
  targetUserId: string | null;
  reason: string;
  details: string | null;
  evidence: { messageId: string; body: string; sentAt: string; fromReportedUser: boolean }[];
  createdAt: string;
};
function Reports() {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("OPEN");
  const q = useQuery({
    queryKey: ["admin-reports", status],
    queryFn: () => api<{ items: Report[] }>(`/api/admin/reports?status=${status}`),
  });
  const [sel, setSel] = useState<Report | null>(null);
  const [action, setAction] = useState("dismiss");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  async function submit() {
    if (!sel) return;
    try {
      await api("/api/admin/reports", {
        body: { reportId: sel.id, action, reasonCode: reason, notes: notes || undefined },
      });
      toast("Action recorded", "success");
      setSel(null);
      setReason("");
      setNotes("");
      qc.invalidateQueries({ queryKey: ["admin-reports"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    }
  }
  return (
    <>
      <H
        title="Report queue"
        sub="Oldest first. Evidence is only what the reporter chose to share."
      />
      <Select
        aria-label="Status filter"
        className="mb-4 max-w-48"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
      >
        {["OPEN", "IN_REVIEW", "ACTIONED", "DISMISSED"].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </Select>
      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        <div>
          {q.isLoading ? (
            <LoadingList />
          ) : q.error ? (
            <ErrorState error={q.error} />
          ) : !q.data?.items.length ? (
            <EmptyState title="Queue is clear" />
          ) : (
            <ul className="space-y-2">
              {q.data.items.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => setSel(r)}
                    className={cn(
                      "bg-surface w-full rounded-2xl p-4 text-left ring-1",
                      sel?.id === r.id ? "ring-coral" : "ring-line",
                    )}
                  >
                    <div className="flex justify-between text-sm">
                      <strong>{r.reason}</strong>
                      <span className="text-ink-3">{new Date(r.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-ink-2 mt-1 text-sm">
                      {r.targetType} · target user {r.targetUserId?.slice(0, 8)}…
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {sel ? (
          <div className="bg-surface ring-line space-y-4 rounded-[22px] p-5 ring-1">
            <h2 className="font-semibold">Report {sel.id.slice(0, 8)}</h2>
            {sel.details ? <p className="text-sm whitespace-pre-wrap">{sel.details}</p> : null}
            {sel.evidence.length ? (
              <div>
                <p className="text-ink-3 mb-2 text-xs font-semibold tracking-wider uppercase">
                  Selected evidence
                </p>
                <ul className="space-y-1.5">
                  {sel.evidence.map((e) => (
                    <li
                      key={e.messageId}
                      className={cn(
                        "rounded-xl p-2 text-sm",
                        e.fromReportedUser ? "bg-surface-2" : "bg-surface ring-line ring-1",
                      )}
                    >
                      <span className="text-ink-3 text-xs">
                        {e.fromReportedUser ? "Reported user" : "Reporter"} ·{" "}
                        {new Date(e.sentAt).toLocaleString()}
                      </span>
                      <p>{e.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Field label="Action">
              {(p) => (
                <Select {...p} value={action} onChange={(e) => setAction(e.target.value)}>
                  {[
                    "dismiss",
                    "warn",
                    "suspend",
                    "remove_photo",
                    "remove_prompt",
                    "cancel_hangout",
                    "remove_message",
                  ].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Reason code">
              {(p) => (
                <Input
                  {...p}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. HARASSMENT_CONFIRMED"
                />
              )}
            </Field>
            <Field label="Notes (internal)">
              {(p) => <Textarea {...p} value={notes} onChange={(e) => setNotes(e.target.value)} />}
            </Field>
            <Button block disabled={reason.length < 2} onClick={submit}>
              Record action
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}

function Photos() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-photos"],
    queryFn: () =>
      api<{ items: { id: string; url: string; ownerId: string }[] }>("/api/admin/photos"),
  });
  async function decide(photoId: string, decision: "approve" | "reject") {
    await api("/api/admin/photos", {
      body: {
        photoId,
        decision,
        reasonCode: decision === "approve" ? "GROUP_OR_NONFACE_OK" : "POLICY_VIOLATION",
      },
    });
    qc.invalidateQueries({ queryKey: ["admin-photos"] });
  }
  return (
    <>
      <H
        title="Photo review"
        sub="Group or non-face photos withheld by verification. Never attempt to identify other people in them."
      />
      {q.isLoading ? (
        <LoadingList />
      ) : !q.data?.items.length ? (
        <EmptyState title="Nothing to review" />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {q.data.items.map((p) => (
            <li key={p.id} className="bg-surface ring-line overflow-hidden rounded-2xl ring-1">
              {}
              <img
                src={p.url}
                alt="Photo awaiting review"
                className="aspect-[4/5] w-full object-cover"
              />
              <div className="grid grid-cols-2 gap-2 p-2">
                <Button size="sm" variant="secondary" onClick={() => decide(p.id, "reject")}>
                  Reject
                </Button>
                <Button size="sm" onClick={() => decide(p.id, "approve")}>
                  Approve
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Eligibility() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ["admin-elig"],
    queryFn: () =>
      api<{
        items: {
          userId: string;
          displayName: string;
          age: string;
          campus: string;
          isDemo: boolean;
        }[];
      }>("/api/admin/eligibility"),
  });
  async function decide(userId: string, field: "age" | "campus", decision: "APPROVED" | "DENIED") {
    try {
      await api("/api/admin/eligibility", {
        body: { userId, field, decision, reasonCode: "MANUAL_REVIEW" },
      });
      qc.invalidateQueries({ queryKey: ["admin-elig"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed (admin only)", "error");
    }
  }
  return (
    <>
      <H
        title="Eligibility review"
        sub="Manual age/campus decisions (admins only). This is not yet an approved launch process — see DECISIONS.md."
      />
      {q.isLoading ? (
        <LoadingList />
      ) : !q.data?.items.length ? (
        <EmptyState title="No pending eligibility" />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-ink-3 text-left">
              <th className="py-2">Member</th>
              <th>Age</th>
              <th>Campus</th>
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((r) => (
              <tr key={r.userId} className="border-line border-t">
                <td className="py-3">
                  {r.displayName} {r.isDemo ? <DemoBadge /> : null}
                </td>
                {(["age", "campus"] as const).map((f) => (
                  <td key={f}>
                    {r[f] === "PENDING" ? (
                      <span className="flex gap-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => decide(r.userId, f, "DENIED")}
                        >
                          Deny
                        </Button>
                        <Button size="sm" onClick={() => decide(r.userId, f, "APPROVED")}>
                          Approve
                        </Button>
                      </span>
                    ) : (
                      r[f]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

type Summary = {
  userId: string;
  displayName: string;
  status: string;
  onboardingCompleted: boolean;
  eligibility: Record<string, string> | null;
  reportsAgainst: number;
  actions: { action: string; reasonCode: string; createdAt: string }[];
  isDemo: boolean;
};
function Users() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["admin-users", term],
    queryFn: () =>
      api<{ items: { userId: string; displayName: string; status: string; isDemo: boolean }[] }>(
        `/api/admin/users?q=${encodeURIComponent(term)}`,
      ),
    enabled: term.length >= 2,
  });
  const detail = useQuery({
    queryKey: ["admin-user", sel],
    queryFn: () => api<Summary>(`/api/admin/users?id=${sel}`),
    enabled: !!sel,
  });
  return (
    <>
      <H
        title="User lookup"
        sub="Minimal summary only. No messages, crushes, lifestyle or date of birth."
      />
      <form
        className="mb-4 flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(q);
        }}
      >
        <Input
          aria-label="Search by name or user id"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or user id"
        />
        <Button type="submit">Search</Button>
      </form>
      <div className="grid gap-6 lg:grid-cols-2">
        <ul className="space-y-2">
          {list.data?.items.map((u) => (
            <li key={u.userId}>
              <button
                className="bg-surface ring-line w-full rounded-2xl p-3 text-left ring-1"
                onClick={() => setSel(u.userId)}
              >
                {u.displayName} · {u.status} {u.isDemo ? <DemoBadge /> : null}
              </button>
            </li>
          ))}
        </ul>
        {detail.data ? (
          <div className="bg-surface ring-line rounded-[22px] p-5 text-sm ring-1">
            <h2 className="text-lg font-semibold">{detail.data.displayName}</h2>
            <p className="text-ink-3">{detail.data.userId}</p>
            <p className="mt-3">
              Status: <strong>{detail.data.status}</strong> · Reports against:{" "}
              <strong>{detail.data.reportsAgainst}</strong>
            </p>
            <pre className="bg-surface-2 mt-3 rounded-xl p-3 text-xs">
              {JSON.stringify(detail.data.eligibility, null, 2)}
            </pre>
            <ul className="mt-3 space-y-1">
              {detail.data.actions.map((a, i) => (
                <li key={i}>
                  {a.action} · {a.reasonCode} · {new Date(a.createdAt).toLocaleDateString()}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </>
  );
}

function Appeals() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-appeals"],
    queryFn: () =>
      api<{ items: { id: string; userId: string; body: string; createdAt: string }[] }>(
        "/api/admin/appeals",
      ),
  });
  async function decide(appealId: string, outcome: "UPHELD" | "OVERTURNED") {
    await api("/api/admin/appeals", { body: { appealId, outcome } });
    qc.invalidateQueries({ queryKey: ["admin-appeals"] });
  }
  return (
    <>
      <H title="Appeals" />
      {!q.data?.items.length ? (
        <EmptyState title="No open appeals" />
      ) : (
        <ul className="space-y-3">
          {q.data.items.map((a) => (
            <li key={a.id} className="bg-surface ring-line rounded-2xl p-4 ring-1">
              <p className="text-ink-3 text-xs">
                {a.userId} · {new Date(a.createdAt).toLocaleString()}
              </p>
              <p className="mt-2 whitespace-pre-wrap">{a.body}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => decide(a.id, "UPHELD")}>
                  Uphold decision
                </Button>
                <Button size="sm" onClick={() => decide(a.id, "OVERTURNED")}>
                  Overturn
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Hotspots() {
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["hotspots"],
    queryFn: () =>
      api<{
        items: {
          id: string;
          slug: string;
          name: string;
          category: string;
          mapX: number;
          mapY: number;
          isDemo: boolean;
        }[];
      }>("/api/hotspots"),
  });
  const [f, setF] = useState({
    slug: "",
    name: "",
    category: "food",
    description: "",
    mapX: 500,
    mapY: 500,
  });
  async function save() {
    try {
      await api("/api/admin/hotspots", { body: { ...f, aliases: [], active: true } });
      toast("Hotspot saved", "success");
      qc.invalidateQueries({ queryKey: ["hotspots"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed (admin only)", "error");
    }
  }
  return (
    <>
      <H
        title="Hotspots"
        sub="Curated public places. Replace the demo placeholders with the real campus inventory (with photo rights)."
      />
      <ul className="mb-8 grid gap-2 md:grid-cols-2">
        {list.data?.items.map((h) => (
          <li key={h.id} className="bg-surface ring-line rounded-2xl p-3 ring-1">
            {h.name}{" "}
            <span className="text-ink-3">
              · {h.category} · ({h.mapX},{h.mapY})
            </span>{" "}
            {h.isDemo ? <DemoBadge /> : null}
          </li>
        ))}
      </ul>
      <div className="grid max-w-xl gap-3">
        <Field label="Slug">
          {(p) => (
            <Input {...p} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} />
          )}
        </Field>
        <Field label="Name">
          {(p) => (
            <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          )}
        </Field>
        <Field label="Category">
          {(p) => (
            <Input
              {...p}
              value={f.category}
              onChange={(e) => setF({ ...f, category: e.target.value })}
            />
          )}
        </Field>
        <Field label="Description">
          {(p) => (
            <Textarea
              {...p}
              value={f.description}
              onChange={(e) => setF({ ...f, description: e.target.value })}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Map X (0–1000)">
            {(p) => (
              <Input
                {...p}
                type="number"
                value={f.mapX}
                onChange={(e) => setF({ ...f, mapX: Number(e.target.value) })}
              />
            )}
          </Field>
          <Field label="Map Y (0–1000)">
            {(p) => (
              <Input
                {...p}
                type="number"
                value={f.mapY}
                onChange={(e) => setF({ ...f, mapY: Number(e.target.value) })}
              />
            )}
          </Field>
        </div>
        <Button onClick={save}>Save hotspot</Button>
      </div>
    </>
  );
}

function Audit() {
  const q = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () =>
      api<{
        items: {
          id: string;
          actorId: string | null;
          action: string;
          targetType: string;
          targetId: string | null;
          createdAt: string;
        }[];
      }>("/api/admin/audit"),
  });
  return (
    <>
      <H title="Audit log" sub="Admins only. Latest 100 entries." />
      {q.error ? (
        <ErrorState error={q.error} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-ink-3 text-left">
              <th className="py-2">When</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {q.data?.items.map((a) => (
              <tr key={a.id} className="border-line border-t">
                <td className="py-2 whitespace-nowrap">{new Date(a.createdAt).toLocaleString()}</td>
                <td className="font-mono text-xs">{a.actorId?.slice(0, 8) ?? "system"}</td>
                <td>{a.action}</td>
                <td className="font-mono text-xs">
                  {a.targetType}:{a.targetId?.slice(0, 8) ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
