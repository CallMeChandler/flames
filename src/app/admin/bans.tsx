"use client";
import { EnvelopeSimple, UserCircle } from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { EmptyState, ErrorState, LoadingList } from "@/components/ui/states";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client/api";
import { BAN_REASONS } from "@/lib/validation/domain";

type Ban = {
  id: string;
  kind: "ACCOUNT" | "EMAIL";
  value: string;
  displayName: string | null;
  reasonCode: string;
  notes: string | null;
  createdAt: string;
  liftedAt: string | null;
};
type Lookup = {
  kind: "ACCOUNT" | "EMAIL";
  accounts: { userId: string; displayName: string | null; status: string; isStaff: boolean }[];
};

const reasonLabel = (v: string) => BAN_REASONS.find((r) => r.value === v)?.label ?? v;

/** Ban by account ID or email address. Never by IP: a hostel or the whole campus can share one. */
export function Bans({ initial = "" }: { initial?: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [value, setValue] = useState(initial);
  const [checked, setChecked] = useState(initial);
  const [reason, setReason] = useState<string>(BAN_REASONS[0].value);
  const [notes, setNotes] = useState("");
  const [alsoEmail, setAlsoEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"active" | "lifted">("active");

  const lookup = useQuery({
    queryKey: ["admin-ban-lookup", checked],
    queryFn: () => api<Lookup>(`/api/admin/bans?lookup=${encodeURIComponent(checked)}`),
    enabled: checked.length > 0,
    staleTime: 0,
  });
  const list = useQuery({
    queryKey: ["admin-bans", view],
    queryFn: () => api<{ items: Ban[] }>(`/api/admin/bans${view === "lifted" ? "?lifted" : ""}`),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-bans"] });
    qc.invalidateQueries({ queryKey: ["admin-ban-lookup"] });
  };

  const found = lookup.data;
  const staff = found?.accounts.some((a) => a.isStaff) ?? false;
  const canBan = !!found && !staff && (found.kind === "EMAIL" || found.accounts.length > 0);

  async function submit() {
    if (!found) return;
    const who =
      found.accounts[0]?.displayName ?? (found.kind === "EMAIL" ? checked : "this account");
    const ok = await confirm({
      title: `Ban ${who}?`,
      body:
        found.kind === "EMAIL" && !found.accounts.length
          ? "Nobody has joined with this address yet. It won't be able to sign up."
          : "They'll be signed out now, hidden from everyone, and unable to sign in again.",
      action: "Ban",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api("/api/admin/bans", {
        body:
          found.kind === "EMAIL"
            ? { action: "ban_email", email: checked, reasonCode: reason, notes: notes || undefined }
            : {
                action: "ban_account",
                userId: checked,
                alsoEmail,
                reasonCode: reason,
                notes: notes || undefined,
              },
      });
      toast(`${who} is banned`, "success");
      setValue("");
      setChecked("");
      setNotes("");
      setView("active");
      refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function lift(b: Ban) {
    const ok = await confirm({
      title: `Let ${b.displayName ?? b.value} back in?`,
      body: "This lifts the ban on the account and its email address together.",
      action: "Lift ban",
    });
    if (!ok) return;
    try {
      await api("/api/admin/bans", { body: { action: "lift", banId: b.id } });
      toast("Ban lifted", "success");
      refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That didn't work. Try again.", "error");
    }
  }

  return (
    <>
      <header className="mb-6">
        <h1 className="display text-4xl">Bans</h1>
        <p className="text-ink-2 mt-1 max-w-2xl">
          Admins only. Ban an account by its ID, or an email address, even one that hasn&apos;t
          joined yet. IP addresses can&apos;t be banned, because campus Wi-Fi shares them between
          hundreds of people.
        </p>
      </header>

      <div className="grid items-start gap-8 xl:grid-cols-[440px_1fr]">
        <section aria-label="Ban someone" className="bg-surface shadow-soft rounded-paper p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setChecked(value.trim());
            }}
          >
            <Field label="Email address or account ID">
              {(p) => (
                <div className="flex gap-2">
                  <Input
                    {...p}
                    value={value}
                    autoComplete="off"
                    onChange={(e) => {
                      setValue(e.target.value);
                      setChecked("");
                    }}
                  />
                  <Button type="submit" variant="secondary" disabled={!value.trim()}>
                    Check
                  </Button>
                </div>
              )}
            </Field>
          </form>

          {lookup.error ? (
            <p role="alert" className="text-danger-ink mt-3 text-sm font-medium">
              {lookup.error instanceof Error ? lookup.error.message : "Couldn't check that"}
            </p>
          ) : null}
          {checked && found ? (
            <div className="mt-4 space-y-4">
              <div role="status" className="bg-surface-2 rounded-xl p-4 text-[15px]">
                {found.accounts.length ? (
                  <ul className="space-y-2">
                    {found.accounts.map((a) => (
                      <li key={a.userId}>
                        <strong>{a.displayName ?? "Hasn't made a profile"}</strong>
                        <span className="text-ink-2">
                          , {a.status.toLowerCase().replaceAll("_", " ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : found.kind === "EMAIL" ? (
                  "Nobody has joined with this address. You can still ban it."
                ) : (
                  "No account has that ID. Copy it from User lookup."
                )}
                {staff ? (
                  <p className="text-danger-ink mt-2 font-medium">
                    This is a staff account. Remove the staff role before banning it.
                  </p>
                ) : null}
              </div>
              {canBan ? (
                <>
                  <Field label="Reason">
                    {(p) => (
                      <Select {...p} value={reason} onChange={(e) => setReason(e.target.value)}>
                        {BAN_REASONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="Notes for staff (optional)">
                    {(p) => (
                      <Textarea
                        {...p}
                        value={notes}
                        maxLength={500}
                        onChange={(e) => setNotes(e.target.value)}
                      />
                    )}
                  </Field>
                  {found.kind === "ACCOUNT" ? (
                    <Toggle
                      checked={alsoEmail}
                      onChange={setAlsoEmail}
                      label="Ban their email address too"
                      description="Otherwise they can delete the account and sign up again."
                    />
                  ) : null}
                  <Button block loading={busy} onClick={submit} className="bg-[#bd1230] text-white">
                    {found.kind === "EMAIL" ? "Ban this address" : "Ban this account"}
                  </Button>
                </>
              ) : null}
            </div>
          ) : null}
        </section>

        <section aria-label="Ban list">
          <div className="mb-4">
            <Segmented
              label="Which bans"
              value={view}
              onChange={setView}
              options={[
                { value: "active", label: "Banned now" },
                { value: "lifted", label: "Lifted" },
              ]}
            />
          </div>
          {list.isLoading ? (
            <LoadingList rows={2} />
          ) : list.error ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : !list.data?.items.length ? (
            <EmptyState title={view === "active" ? "Nobody is banned" : "No lifted bans"} />
          ) : (
            <ul className="bg-surface shadow-soft rounded-paper divide-line divide-y">
              {list.data.items.map((b) => {
                const I = b.kind === "EMAIL" ? EnvelopeSimple : UserCircle;
                return (
                  <li key={b.id} className="flex items-center gap-4 p-4">
                    <I size={26} className="text-ink-2 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-all">
                        {b.kind === "EMAIL" ? b.value : (b.displayName ?? b.value)}
                      </p>
                      <p className="text-ink-2 text-sm">
                        {reasonLabel(b.reasonCode)}, {new Date(b.createdAt).toLocaleDateString()}
                        {b.liftedAt ? `, lifted ${new Date(b.liftedAt).toLocaleDateString()}` : ""}
                      </p>
                      {b.notes ? <p className="mt-1 text-sm">{b.notes}</p> : null}
                    </div>
                    {!b.liftedAt ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => lift(b)}
                        aria-label={`Lift ban on ${b.displayName ?? b.value}`}
                      >
                        Lift ban
                      </Button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
