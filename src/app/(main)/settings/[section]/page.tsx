"use client";
import { ArrowLeft } from "@phosphor-icons/react";
import { useConfirm } from "@/components/ui/confirm";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Field, Input, Toggle } from "@/components/ui/field";
import { Card, EmptyState, ErrorState, LoadingList, PageHeader } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { PhotoManager, usePhotos } from "@/components/verification/photo-manager";
import { VerifyFlow } from "@/components/verification/verify-flow";
import * as S from "@/components/onboarding/steps";
import type { Catalog, OwnProfile } from "@/components/onboarding/wizard";

const TITLES: Record<string, string> = {
  profile: "Your details",
  photos: "Photos & verification",
  prompts: "Prompts",
  interests: "Interests & spots",
  lifestyle: "Lifestyle & vibe",
  preferences: "Preferences",
  notifications: "Notifications",
  blocked: "Blocked people",
  consents: "Consents",
  data: "Your data",
  delete: "Delete account",
};

export default function SettingsSection() {
  const { section } = useParams<{ section: string }>();
  const router = useRouter();
  if (!TITLES[section])
    return (
      <EmptyState
        title="Not found"
        action={
          <Link href="/settings" className="text-pen font-medium">
            Back to settings
          </Link>
        }
      />
    );
  return (
    <div>
      <div className="px-5 pt-4">
        <button className="tap text-ink-2 text-sm font-medium" onClick={() => router.back()}>
          <ArrowLeft size={18} weight="bold" className="mr-1.5 inline" aria-hidden />
          Back
        </button>
      </div>
      <PageHeader title={TITLES[section]!} />
      <div className="px-5 pb-10">
        {["profile", "prompts", "interests", "lifestyle", "preferences"].includes(section) ? (
          <ProfileEditor section={section} />
        ) : null}
        {section === "photos" ? <PhotosSection /> : null}
        {section === "notifications" ? <Notifications /> : null}
        {section === "blocked" ? <Blocked /> : null}
        {section === "consents" ? <Consents /> : null}
        {section === "data" ? <DataExport /> : null}
        {section === "delete" ? <DeleteAccount /> : null}
      </div>
    </div>
  );
}

function ProfileEditor({ section }: { section: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const catalog = useQuery({ queryKey: ["catalog"], queryFn: () => api<Catalog>("/api/catalog") });
  const own = useQuery({
    queryKey: ["own-profile"],
    queryFn: () => api<OwnProfile>("/api/profile"),
  });
  if (catalog.isLoading || own.isLoading) return <LoadingList rows={3} />;
  if (catalog.error || own.error) return <ErrorState error={catalog.error ?? own.error} />;
  const done = () => {
    toast("Saved", "success");
    qc.invalidateQueries({ queryKey: ["own-profile"] });
  };
  const props = { own: own.data!, catalog: catalog.data!, onDone: done };
  if (section === "profile") return <S.Details own={own.data!} onDone={done} onDenied={() => {}} />;
  if (section === "prompts") return <S.Prompts {...props} />;
  if (section === "interests") return <S.Interests {...props} />;
  if (section === "lifestyle") return <S.Lifestyle {...props} />;
  return <S.Preferences {...props} />;
}

function PhotosSection() {
  const { data } = usePhotos();
  const needsVerify = data?.items.some((p) => p.verificationState === "PENDING");
  return (
    <div className="space-y-8">
      <PhotoManager />
      {needsVerify ? (
        <section>
          <h2 className="display mb-3 text-2xl">Verify new photos</h2>
          <p className="text-ink-2 mb-4">
            New photos stay hidden until a quick live check confirms they&apos;re you.
          </p>
          <VerifyFlow />
        </section>
      ) : null}
    </div>
  );
}

type Prefs = {
  likes: boolean;
  matches: boolean;
  messages: boolean;
  friends: boolean;
  hangouts: boolean;
  pushEnabled: boolean;
  quietHoursStart: number | null;
  quietHoursEnd: number | null;
};
function Notifications() {
  const q = useQuery({
    queryKey: ["notif-prefs"],
    queryFn: () => api<Prefs>("/api/notifications/preferences"),
  });
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <LoadingList rows={2} />;
  return <NotificationsForm initial={q.data} />;
}

function NotificationsForm({ initial }: { initial: Prefs }) {
  const toast = useToast();
  const push = useQuery({
    queryKey: ["push-key"],
    queryFn: () => api<{ vapidPublicKey: string | null }>("/api/push/subscriptions"),
  });
  const [p, setP] = useState<Prefs>(initial);
  async function save(next: Prefs) {
    setP(next);
    const { pushEnabled: _p, ...rest } = next;
    await api("/api/notifications/preferences", { method: "PUT", body: rest }).catch(() =>
      toast("Couldn't save", "error"),
    );
  }
  const toTime = (m: number | null) =>
    m == null
      ? ""
      : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const fromTime = (s: string) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null);
  async function enablePush() {
    const key = push.data?.vapidPublicKey;
    if (!key || !("serviceWorker" in navigator) || !("PushManager" in window))
      return toast("Push isn't available on this device or isn't configured yet.", "error");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return toast("Notifications were not allowed.", "error");
      const reg = await navigator.serviceWorker.ready;
      const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      });
      await api("/api/push/subscriptions", { body: sub.toJSON() });
      setP({ ...p!, pushEnabled: true });
      toast("Push notifications on", "success");
    } catch {
      toast("Couldn't enable push notifications", "error");
    }
  }
  return (
    <div className="space-y-6">
      <Card className="divide-line divide-y py-1">
        {(["likes", "matches", "messages", "friends", "hangouts"] as const).map((k) => (
          <Toggle
            key={k}
            checked={p[k]}
            onChange={(v) => save({ ...p, [k]: v })}
            label={k[0]!.toUpperCase() + k.slice(1)}
          />
        ))}
      </Card>
      <p className="text-ink-2 text-sm">
        Previews are always generic (for example “You have a new message”). Names, message text,
        crushes and lifestyle details are never included.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Quiet from">
          {(a) => (
            <Input
              {...a}
              type="time"
              value={toTime(p.quietHoursStart)}
              onChange={(e) => save({ ...p, quietHoursStart: fromTime(e.target.value) })}
            />
          )}
        </Field>
        <Field label="Quiet until">
          {(a) => (
            <Input
              {...a}
              type="time"
              value={toTime(p.quietHoursEnd)}
              onChange={(e) => save({ ...p, quietHoursEnd: fromTime(e.target.value) })}
            />
          )}
        </Field>
      </div>
      {p.pushEnabled ? (
        <Button
          variant="secondary"
          block
          onClick={async () => {
            await api("/api/push/subscriptions", { method: "DELETE" });
            setP({ ...p, pushEnabled: false });
          }}
        >
          Turn off push on all devices
        </Button>
      ) : (
        <Button block onClick={enablePush}>
          Turn on push notifications
        </Button>
      )}
      <p className="text-ink-3 text-xs">
        On iPhone, push requires iOS 16.4+ and FLAMES added to your Home Screen.
      </p>
    </div>
  );
}

function Blocked() {
  const confirm = useConfirm();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["blocked"],
    queryFn: () => api<{ items: { userId: string; displayName: string }[] }>("/api/blocks"),
  });
  if (q.isLoading) return <LoadingList rows={2} />;
  if (!q.data?.items.length)
    return (
      <EmptyState
        title="No one blocked"
        body="People you block can't see or contact you anywhere on FLAMES."
      />
    );
  return (
    <ul className="space-y-2">
      {q.data.items.map((b) => (
        <li
          key={b.userId}
          className="bg-surface shadow-soft flex items-center justify-between rounded-2xl p-3 pl-4"
        >
          <span className="font-medium">{b.displayName}</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              if (
                await confirm({
                  title: `Unblock ${b.displayName}?`,
                  body: "Past matches and chats won't come back.",
                  action: "Unblock",
                })
              ) {
                await api(`/api/blocks/${b.userId}`, { method: "DELETE" });
                qc.invalidateQueries({ queryKey: ["blocked"] });
              }
            }}
          >
            Unblock
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Consents() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["consents"],
    queryFn: () =>
      api<{
        items: {
          id: string;
          purpose: string;
          version: string;
          grantedAt: string;
          revokedAt: string | null;
        }[];
      }>("/api/consents"),
  });
  const revocable = ["LIFESTYLE_MATCHING", "BIOMETRIC_VERIFICATION", "PUSH_NOTIFICATIONS"];
  if (q.isLoading) return <LoadingList rows={3} />;
  return (
    <ul className="space-y-2">
      {q.data?.items.map((c) => (
        <li
          key={c.id}
          className="bg-surface shadow-soft flex items-center justify-between gap-3 rounded-2xl p-4"
        >
          <div>
            <p className="font-medium">{c.purpose.replaceAll("_", " ").toLowerCase()}</p>
            <p className="text-ink-3 text-xs">
              version {c.version}, {new Date(c.grantedAt).toLocaleDateString()}
              {c.revokedAt ? `, withdrawn ${new Date(c.revokedAt).toLocaleDateString()}` : ""}
            </p>
          </div>
          {!c.revokedAt && revocable.includes(c.purpose) ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                await api("/api/consents", { body: { purpose: c.purpose } });
                qc.invalidateQueries({ queryKey: ["consents"] });
              }}
            >
              Withdraw
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function DataExport() {
  return (
    <div className="space-y-4">
      <p className="text-ink-2">
        Download a copy of what you&apos;ve shared with FLAMES as JSON: your profile, preferences,
        likes and crushes you sent, matches, messages you wrote and more. Other people&apos;s
        private information isn&apos;t included.
      </p>
      <a
        href="/api/account"
        download
        className="bg-ink text-bg rounded-paper flex h-14 items-center justify-center font-semibold"
      >
        Download my data
      </a>
    </div>
  );
}

function DeleteAccount() {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const [confirmText, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  async function del() {
    setBusy(true);
    try {
      await api("/api/account", { body: { action: "delete", confirm: confirmText } });
      await authClient.signOut().catch(() => {});
      qc.clear();
      router.replace("/");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete", "error");
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <Card className="text-ink-2 space-y-2 text-[15px]">
        <p>
          <strong className="text-ink">This is permanent.</strong> Your profile, photos,
          preferences, likes, crushes, matches and friendships are deleted. Messages you sent are
          erased from conversations.
        </p>
        <p>
          Reports you were involved in may keep a limited record for safety, under our retention
          policy.
        </p>
        <p>
          Want a break instead? You can{" "}
          <Link href="/settings" className="text-pen font-medium underline">
            pause your account
          </Link>
          .
        </p>
      </Card>
      <Field label='Type "DELETE" to confirm'>
        {(a) => (
          <Input
            {...a}
            value={confirmText}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
          />
        )}
      </Field>
      <Button
        variant="danger"
        size="lg"
        block
        loading={busy}
        disabled={confirmText !== "DELETE"}
        onClick={del}
      >
        Delete my account
      </Button>
    </div>
  );
}
