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
import { Bans } from "./bans";
import { Personas } from "./personas";

const TABS = [
  ["overview", "Overview"],
  ["reports", "Report queue"],
  ["photos", "Photo review"],
  ["missed", "Missed connections"],
  ["eligibility", "Eligibility"],
  ["users", "User lookup"],
  ["bans", "Bans"],
  ["appeals", "Appeals"],
  ["hotspots", "Hotspots"],
  ["personas", "Test personas"],
  ["audit", "Audit log"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function Admin() {
  const [tab, setTab] = useState<Tab>("overview");
  const [banTarget, setBanTarget] = useState("");
  const ban = (userId: string) => {
    setBanTarget(userId);
    setTab("bans");
  };
  return (
    <div className="grid min-h-dvh md:grid-cols-[240px_1fr]">
      <aside className="border-line bg-surface min-w-0 border-b p-5 md:border-r md:border-b-0">
        <Link href="/app">
          <Logo size={24} />
        </Link>
        <p className="text-ink-2 mt-2 text-sm font-semibold">Staff</p>
        <nav className="mt-6 flex gap-1 overflow-x-auto md:flex-col" aria-label="Admin sections">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              onClick={() => {
                setBanTarget("");
                setTab(k);
              }}
              aria-current={tab === k ? "page" : undefined}
              className={cn(
                "min-h-11 shrink-0 rounded-xl px-3 text-left text-sm font-medium whitespace-nowrap",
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
        {tab === "overview" && <Overview />}
        {tab === "reports" && <Reports onBan={ban} />}
        {tab === "photos" && <Photos />}
        {tab === "missed" && <Missed />}
        {tab === "eligibility" && <Eligibility />}
        {tab === "users" && <Users onBan={ban} />}
        {tab === "bans" && <Bans key={banTarget} initial={banTarget} />}
        {tab === "appeals" && <Appeals />}
        {tab === "hotspots" && <Hotspots />}
        {tab === "personas" && <Personas />}
        {tab === "audit" && <Audit />}
      </main>
    </div>
  );
}

function H({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mb-6">
      <h1 className="display text-3xl">{title}</h1>
      {sub ? <p className="text-ink-2 mt-1">{sub}</p> : null}
    </header>
  );
}

type Metrics = {
  generatedAt: string;
  members: string;
  onboardingCompleted: string;
  onboardingRate: number | null;
  photoVerified: string;
  activeLast7Days: string;
  matchesLast7Days: string;
  friendshipsLast7Days: string;
  hangoutsLast7Days: string;
  reportsOpen: number;
  reportsInReview: number;
  medianReportResolutionHours: number | null;
  reportsResolved30Days: number;
};
function Overview() {
  const q = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => api<Metrics>("/api/admin/overview"),
  });
  const d = q.data;
  const tiles: [string, string, string?][] = d
    ? [
        ["Members", d.members, "excludes demo accounts"],
        [
          "Finished onboarding",
          d.onboardingCompleted,
          d.onboardingRate === null ? undefined : `${d.onboardingRate}% of members`,
        ],
        ["Photo verified", d.photoVerified],
        ["Active, last 7 days", d.activeLast7Days],
        ["New matches, 7 days", d.matchesLast7Days],
        ["New friendships, 7 days", d.friendshipsLast7Days],
        ["Hangouts held, 7 days", d.hangoutsLast7Days],
        ["Open reports", String(d.reportsOpen), `${d.reportsInReview} in review`],
        [
          "Median time to resolve",
          d.medianReportResolutionHours === null ? "—" : `${d.medianReportResolutionHours} h`,
          `${d.reportsResolved30Days} resolved in 30 days`,
        ],
      ]
    : [];
  return (
    <>
      <H
        title="Overview"
        sub="Aggregate counts only. Counts between 1 and 4 show as <5 so no individual can be singled out."
      />
      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {tiles.map(([label, value, note]) => (
              <div key={label} className="bg-surface shadow-soft rounded-paper p-5">
                <dt className="text-ink-2 text-sm">{label}</dt>
                <dd className="display mt-1 text-3xl tabular-nums">{value}</dd>
                {note ? <dd className="text-ink-3 mt-1 text-xs">{note}</dd> : null}
              </div>
            ))}
          </dl>
          <p className="text-ink-3 mt-4 text-xs">
            Generated {new Date(d!.generatedAt).toLocaleString()}. No chats, crushes, lifestyle
            answers or verification details are counted here.
          </p>
        </>
      )}
    </>
  );
}

type Report = {
  id: string;
  priority: "URGENT" | "HIGH" | "NORMAL";
  assigned: boolean;
  assignedToMe: boolean;
  status: string;
  targetType: string;
  targetId: string;
  targetUserId: string | null;
  reason: string;
  details: string | null;
  evidence: {
    messageId: string;
    body: string;
    sentAt: string;
    fromReportedUser: boolean;
    mediaUrl: string | null;
  }[];
  targetMediaUrl: string | null;
  createdAt: string;
};
function Reports({ onBan }: { onBan: (userId: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState("OPEN");
  const [mine, setMine] = useState(false);
  const q = useQuery({
    queryKey: ["admin-reports", status, mine],
    queryFn: () =>
      api<{ items: Report[] }>(`/api/admin/reports?status=${status}${mine ? "&mine=1" : ""}`),
  });
  async function claim(r: Report, release: boolean) {
    try {
      await api(`/api/admin/reports/${r.id}/${release ? "release" : "claim"}`, { body: {} });
      toast(release ? "Released back to the queue" : "Claimed. It's now in review", "success");
      setSel(null);
      qc.invalidateQueries({ queryKey: ["admin-reports"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    }
  }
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
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          aria-label="Status filter"
          className="max-w-48"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {["OPEN", "IN_REVIEW", "ACTIONED", "DISMISSED"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Assigned to me
        </label>
      </div>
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
                      sel?.id === r.id ? "ring-marker" : "ring-line",
                    )}
                  >
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2">
                        {r.priority !== "NORMAL" ? (
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-xs font-semibold",
                              r.priority === "URGENT"
                                ? "text-danger-ink ring-1 ring-current"
                                : "bg-surface-2 text-ink ring-line ring-1",
                            )}
                          >
                            {r.priority === "URGENT" ? "Urgent" : "High"}
                          </span>
                        ) : null}
                        <strong>{r.reason}</strong>
                      </span>
                      <span className="text-ink-3">{new Date(r.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-ink-2 mt-1 text-sm">
                      {r.targetType}, about user {r.targetUserId?.slice(0, 8)}…
                      {r.assignedToMe ? ", yours" : r.assigned ? ", claimed" : ""}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {sel ? (
          <div className="bg-surface shadow-soft rounded-paper space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Report {sel.id.slice(0, 8)}</h2>
              {sel.status === "OPEN" ? (
                <Button size="sm" variant="secondary" onClick={() => claim(sel, false)}>
                  Claim
                </Button>
              ) : sel.status === "IN_REVIEW" && sel.assignedToMe ? (
                <Button size="sm" variant="ghost" onClick={() => claim(sel, true)}>
                  Release
                </Button>
              ) : null}
            </div>
            {sel.targetUserId ? (
              <Button size="sm" variant="danger" onClick={() => onBan(sel.targetUserId!)}>
                Ban the reported account
              </Button>
            ) : null}
            {sel.details ? <p className="text-sm whitespace-pre-wrap">{sel.details}</p> : null}
            {sel.targetMediaUrl ? (
              <img src={sel.targetMediaUrl} alt="Reported image" className="max-h-64 rounded-xl" />
            ) : null}
            {sel.evidence.length ? (
              <div>
                <p className="mb-2 text-sm font-semibold">Selected evidence</p>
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
                        {e.fromReportedUser ? "Reported user" : "Reporter"},{" "}
                        {new Date(e.sentAt).toLocaleString()}
                      </span>
                      {e.mediaUrl ? (
                        <img
                          src={e.mediaUrl}
                          alt="Image selected as evidence"
                          className="mt-1 max-h-48 rounded-lg"
                        />
                      ) : null}
                      {e.body ? <p>{e.body}</p> : null}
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
                    "remove_circle",
                    "remove_missed_connection",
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

type MissedPost = {
  id: string;
  body: string;
  flagged: boolean;
  hangoutTitle: string;
  createdAt: string;
};
function Missed() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ["admin-missed"],
    queryFn: () => api<{ items: MissedPost[] }>("/api/admin/missed-connections"),
    retry: false,
  });
  async function decide(postId: string, decision: "approve" | "reject", reasonCode: string) {
    try {
      await api("/api/admin/missed-connections", { body: { postId, decision, reasonCode } });
      qc.invalidateQueries({ queryKey: ["admin-missed"] });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed", "error");
    }
  }
  return (
    <>
      <H
        title="Missed connections"
        sub="Approve only posts that describe a moment, not a person. Reject names, looks, clothing, contact details, or anything that could single someone out or feel like being watched."
      />
      {q.isLoading ? (
        <LoadingList />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.items.length ? (
        <EmptyState title="Nothing waiting" />
      ) : (
        <ul className="space-y-3">
          {q.data.items.map((p) => (
            <li key={p.id} className="bg-surface shadow-soft rounded-2xl p-4">
              <p className="text-ink-3 text-xs">
                {p.hangoutTitle}, {new Date(p.createdAt).toLocaleString()}
                {p.flagged ? (
                  <span className="text-danger-ink ml-2 font-semibold">
                    Flagged: may describe appearance
                  </span>
                ) : null}
              </p>
              <p className="mt-1 whitespace-pre-wrap">“{p.body}”</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" onClick={() => decide(p.id, "approve", "OK_MOMENT_ONLY")}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => decide(p.id, "reject", "IDENTIFYING_OR_POLICY")}
                >
                  Reject
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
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
            <li key={p.id} className="bg-surface shadow-soft overflow-hidden rounded-2xl">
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
        sub="Manual age/campus decisions (admins only). This is not yet an approved launch process. See DECISIONS.md."
      />
      {q.isLoading ? (
        <LoadingList />
      ) : !q.data?.items.length ? (
        <EmptyState title="No pending eligibility" />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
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
        </div>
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
function Users({ onBan }: { onBan: (userId: string) => void }) {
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
          aria-label="Search by name or account ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or account ID"
        />
        <Button type="submit">Search</Button>
      </form>
      <div className="grid gap-6 lg:grid-cols-2">
        <ul className="space-y-2">
          {list.data?.items.map((u) => (
            <li key={u.userId}>
              <button
                className="bg-surface shadow-soft w-full rounded-2xl p-3 text-left"
                onClick={() => setSel(u.userId)}
              >
                {u.displayName}, {u.status.toLowerCase()} {u.isDemo ? <DemoBadge /> : null}
              </button>
            </li>
          ))}
        </ul>
        {detail.data ? (
          <div className="bg-surface shadow-soft rounded-paper p-5 text-sm">
            <h2 className="text-lg font-semibold">{detail.data.displayName}</h2>
            <p className="text-ink-3 break-all">{detail.data.userId}</p>
            <Button
              size="sm"
              variant="danger"
              className="mt-3"
              onClick={() => onBan(detail.data!.userId)}
            >
              Ban this account
            </Button>
            <p className="mt-3">
              Status: <strong>{detail.data.status}</strong>. Reports against:{" "}
              <strong>{detail.data.reportsAgainst}</strong>
            </p>
            <pre className="bg-surface-2 mt-3 rounded-xl p-3 text-xs">
              {JSON.stringify(detail.data.eligibility, null, 2)}
            </pre>
            <ul className="mt-3 space-y-1">
              {detail.data.actions.map((a, i) => (
                <li key={i}>
                  {a.action}, {a.reasonCode}, {new Date(a.createdAt).toLocaleDateString()}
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
            <li key={a.id} className="bg-surface shadow-soft rounded-2xl p-4">
              <p className="text-ink-3 text-xs">
                {a.userId}, {new Date(a.createdAt).toLocaleString()}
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
          <li key={h.id} className="bg-surface shadow-soft rounded-2xl p-3">
            {h.name}{" "}
            <span className="text-ink-3">
              {h.category} ({h.mapX},{h.mapY})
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
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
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
                  <td className="py-2 whitespace-nowrap">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="font-mono text-xs">{a.actorId?.slice(0, 8) ?? "system"}</td>
                  <td>{a.action}</td>
                  <td className="font-mono text-xs">
                    {a.targetType}:{a.targetId?.slice(0, 8) ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
