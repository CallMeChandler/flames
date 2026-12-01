"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { api } from "@/lib/client/api";
import { authClient } from "@/lib/auth/client";
import { Card, PageHeader } from "@/components/ui/states";
import { Toggle } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { MODE_COPY } from "@/lib/validation/domain";

type Me = {
  profile: { status: string } | null;
  modes: {
    mode: "SPARK" | "CIRCLE" | "HANGOUTS";
    enabled: boolean;
    paused: boolean;
    incognito: boolean;
  }[];
  eligibility: { age: string; campus: string; photo: string } | null;
};

const LINKS = [
  ["notifications", "Notifications"],
  ["blocked", "Blocked people"],
  ["consents", "Consents"],
  ["data", "Download my data"],
  ["delete", "Delete account"],
] as const;

function subscribeTheme(cb: () => void) {
  window.addEventListener("flames-theme", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("flames-theme", cb);
    window.removeEventListener("storage", cb);
  };
}
function readTheme(): "system" | "light" | "dark" {
  const t = localStorage.getItem("flames-theme");
  return t === "light" || t === "dark" ? t : "system";
}

export default function SettingsPage() {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: () => api<Me>("/api/me") });
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as const);
  function applyTheme(t: "system" | "light" | "dark") {
    if (t === "system") localStorage.removeItem("flames-theme");
    else localStorage.setItem("flames-theme", t);
    const dark =
      t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    window.dispatchEvent(new Event("flames-theme"));
  }
  async function mode(m: string, patch: Record<string, boolean>) {
    try {
      await api("/api/account", { body: { action: "mode", mode: m, ...patch } });
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["discover"] });
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update", "error");
    }
  }
  async function pause() {
    const paused = me.data?.profile?.status === "PAUSED";
    if (!paused && !confirm("Pause your account? You'll be hidden everywhere until you resume."))
      return;
    await api("/api/account", { body: { action: paused ? "resume" : "pause" } }).catch((e) =>
      toast(e.message, "error"),
    );
    router.refresh();
  }
  async function signOut() {
    await authClient.signOut();
    qc.clear(); // drop all cached private data from memory
    router.replace("/");
  }
  return (
    <div>
      <PageHeader title="Settings" />
      <div className="space-y-6 px-5 pb-10">
        <section aria-labelledby="modes-h">
          <h2
            id="modes-h"
            className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase"
          >
            Modes
          </h2>
          <Card className="divide-line divide-y py-1">
            {me.data?.modes.map((m) => (
              <div key={m.mode} className="py-1">
                <Toggle
                  checked={m.enabled}
                  onChange={(v) => mode(m.mode, { enabled: v })}
                  label={MODE_COPY[m.mode].name}
                  description={
                    m.mode === "SPARK"
                      ? "Turning Spark off withdraws your pending likes and crushes."
                      : MODE_COPY[m.mode].blurb
                  }
                />
                {m.enabled && m.mode !== "HANGOUTS" ? (
                  <div className="pb-2 pl-4">
                    <Toggle
                      checked={m.paused}
                      onChange={(v) => mode(m.mode, { paused: v })}
                      label={`Pause ${MODE_COPY[m.mode].name}`}
                      description="Hidden from discovery; existing chats stay."
                    />
                    <Toggle
                      checked={m.incognito}
                      onChange={(v) => mode(m.mode, { incognito: v })}
                      label="Incognito"
                      description={
                        m.mode === "SPARK"
                          ? "Only people you like can see you."
                          : "Only people you send requests to can see you."
                      }
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </Card>
        </section>
        <section aria-labelledby="ap-h">
          <h2
            id="ap-h"
            className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase"
          >
            Appearance
          </h2>
          <Segmented
            label="Theme"
            value={theme}
            onChange={applyTheme}
            options={[
              { value: "system", label: "System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </section>
        <section aria-labelledby="el-h">
          <h2
            id="el-h"
            className="text-ink-3 mb-2 text-xs font-semibold tracking-[0.14em] uppercase"
          >
            Eligibility
          </h2>
          <Card className="space-y-1 text-[15px]">
            <p>
              Photo verification: <strong>{me.data?.eligibility?.photo ?? "—"}</strong>
            </p>
            <p>
              Age eligibility: <strong>{me.data?.eligibility?.age ?? "—"}</strong>
            </p>
            <p>
              Campus eligibility: <strong>{me.data?.eligibility?.campus ?? "—"}</strong>
            </p>
            <p className="text-ink-3 pt-1 text-xs">
              Photo Verified confirms your photos match a live selfie. It isn&apos;t an age or
              enrollment check.
            </p>
          </Card>
        </section>
        <nav
          aria-label="More settings"
          className="bg-surface ring-line overflow-hidden rounded-[22px] ring-1"
        >
          {LINKS.map(([s, label]) => (
            <Link
              key={s}
              href={`/settings/${s}`}
              className="border-line hover:bg-surface-2 flex min-h-14 items-center justify-between border-b px-5 last:border-0"
            >
              <span className={s === "delete" ? "text-danger-ink" : ""}>{label}</span>
              <span aria-hidden className="text-ink-3">
                →
              </span>
            </Link>
          ))}
          <Link
            href="/guidelines"
            className="border-line hover:bg-surface-2 flex min-h-14 items-center justify-between border-t px-5"
          >
            <span>Community guidelines & safety</span>
            <span aria-hidden className="text-ink-3">
              →
            </span>
          </Link>
        </nav>
        <div className="grid gap-3">
          <Button variant="secondary" onClick={pause}>
            {me.data?.profile?.status === "PAUSED" ? "Resume account" : "Pause account"}
          </Button>
          <Button variant="ghost" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
