"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { DemoBadge, ToggleChip } from "@/components/ui/chip";
import { Card } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { PhotoManager, usePhotos } from "@/components/verification/photo-manager";
import { VerifyFlow } from "@/components/verification/verify-flow";
import { cn } from "@/components/ui/cn";
import {
  GENDER_LABEL,
  GENDERS,
  INTENTIONS,
  INTERESTS_MAX,
  INTERESTS_MIN,
  LIFESTYLE_CATEGORIES,
  LIFESTYLE_OPTIONS,
  LIFESTYLE_VISIBILITY,
  MODE_COPY,
  MODES,
  PHOTO_MIN,
  PROMPT_ANSWER_MAX,
  type LifestyleKey,
  type OnboardingStep,
} from "@/lib/validation/domain";
import type { Catalog, OwnProfile } from "./wizard";

type StepProps = { onDone: () => void; back?: () => void };

function Nav({ back, children }: { back?: () => void; children: ReactNode }) {
  return (
    <div className="pb-safe from-bg via-bg sticky bottom-0 -mx-5 mt-10 flex gap-3 bg-gradient-to-t to-transparent px-5 pt-6 pb-5">
      {back ? (
        <Button type="button" variant="secondary" size="lg" onClick={back} aria-label="Back">
          ←
        </Button>
      ) : null}
      <div className="flex-1">{children}</div>
    </div>
  );
}

function useSave() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(path: string, body: unknown, after: () => void) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { body });
      after();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Couldn't save";
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, save };
}

// ───────────── Details ─────────────
export function Details({
  own,
  onDone,
  onDenied,
}: {
  own: OwnProfile;
  onDone: () => void;
  onDenied: () => void;
}) {
  const p = own.profile;
  const [f, setF] = useState({
    displayName: p?.displayName ?? "",
    dob: p?.dob ?? "",
    pronouns: p?.pronouns ?? "",
    gender: p?.gender ?? "",
    genderSelfDescription: p?.genderSelfDescription ?? "",
    course: p?.course ?? "",
    branch: p?.branch ?? "",
    graduationYear: p?.graduationYear?.toString() ?? "",
    acceptTerms: !!p,
    acceptPrivacy: !!p,
    confirmAdult: !!p,
  });
  const { busy, error, save } = useSave();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: e.target.value }));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await save(
      "/api/onboarding/details",
      {
        displayName: f.displayName,
        dob: f.dob,
        pronouns: f.pronouns || null,
        gender: f.gender || null,
        genderSelfDescription: f.genderSelfDescription || null,
        course: f.course || null,
        branch: f.branch || null,
        graduationYear: f.graduationYear ? Number(f.graduationYear) : null,
        acceptTerms: f.acceptTerms,
        acceptPrivacy: f.acceptPrivacy,
        confirmAdult: f.confirmAdult,
      },
      async () => {
        const me = await api<{ eligibility: { age: string } | null }>("/api/me");
        if (me.eligibility?.age === "DENIED") onDenied();
        else onDone();
      },
    );
  }
  const [maxDob] = useState(() =>
    new Date(Date.now() - 18 * 365.25 * 86400_000).toISOString().slice(0, 10),
  );
  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <Field label="First name" hint="This is how you'll appear. First name only.">
        {(a) => (
          <Input
            {...a}
            autoComplete="given-name"
            value={f.displayName}
            onChange={set("displayName")}
            required
            maxLength={30}
          />
        )}
      </Field>
      <Field
        label="Date of birth"
        hint="Private — only your age is shown. It can't be changed later."
      >
        {(a) => (
          <Input
            {...a}
            type="date"
            max={maxDob}
            value={f.dob}
            onChange={set("dob")}
            disabled={!!p}
            required
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gender" hint="Needed for Spark matching. Not shown on your profile.">
          {(a) => (
            <Select {...a} value={f.gender} onChange={set("gender")}>
              <option value="">Prefer not to say</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {GENDER_LABEL[g]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Pronouns (optional)">
          {(a) => (
            <Input
              {...a}
              placeholder="e.g. she/her"
              value={f.pronouns}
              onChange={set("pronouns")}
              maxLength={30}
            />
          )}
        </Field>
      </div>
      {f.gender === "SELF_DESCRIBED" ? (
        <Field label="Self-description (optional)">
          {(a) => (
            <Input
              {...a}
              value={f.genderSelfDescription}
              onChange={set("genderSelfDescription")}
              maxLength={40}
            />
          )}
        </Field>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Course (optional)">
          {(a) => (
            <Input
              {...a}
              placeholder="B.Tech"
              value={f.course}
              onChange={set("course")}
              maxLength={60}
            />
          )}
        </Field>
        <Field label="Branch (optional)">
          {(a) => (
            <Input
              {...a}
              placeholder="CSE"
              value={f.branch}
              onChange={set("branch")}
              maxLength={60}
            />
          )}
        </Field>
      </div>
      <Field
        label="Graduation year (optional)"
        hint="Self-reported. FLAMES doesn't treat this as verified campus membership."
      >
        {(a) => (
          <Input
            {...a}
            type="number"
            inputMode="numeric"
            min={2000}
            max={2040}
            value={f.graduationYear}
            onChange={set("graduationYear")}
          />
        )}
      </Field>
      <fieldset className="bg-surface ring-line space-y-3 rounded-[22px] p-4 ring-1">
        <legend className="sr-only">Agreements</legend>
        {(
          [
            ["confirmAdult", "I'm 18 or older."],
            ["acceptTerms", "I agree to the community guidelines."],
            ["acceptPrivacy", "I've read the privacy notice."],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              className="size-5 accent-[var(--coral)]"
              checked={f[k]}
              onChange={(e) => setF((s) => ({ ...s, [k]: e.target.checked }))}
              disabled={!!p}
            />
            {label}
          </label>
        ))}
        <p className="text-ink-3 text-xs">
          Your date of birth is a declaration, not proof of age. Access may also require a separate
          eligibility check.
        </p>
      </fieldset>
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav>
        <Button type="submit" size="lg" block loading={busy}>
          Continue
        </Button>
      </Nav>
    </form>
  );
}

export function NotEligible() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-6 text-center">
      <div className="max-w-sm">
        <h1 className="display text-3xl font-semibold">FLAMES is for adults only.</h1>
        <p className="text-ink-2 mt-3">
          Based on the date of birth you entered, you can&apos;t use FLAMES. If you made a mistake,
          contact support from the help page.
        </p>
      </div>
    </main>
  );
}

// ───────────── Modes ─────────────
export function Modes({ own, onDone, back }: StepProps & { own: OwnProfile }) {
  const enabled = (m: string) => own.modes.find((x) => x.mode === m)?.enabled ?? false;
  const [v, setV] = useState({
    spark: enabled("SPARK"),
    circle: enabled("CIRCLE"),
    hangouts: enabled("HANGOUTS"),
  });
  const { busy, error, save } = useSave();
  const tone = {
    SPARK: "ring-coral bg-[color-mix(in_oklab,var(--coral)_8%,var(--surface))]",
    CIRCLE: "ring-violet bg-[color-mix(in_oklab,var(--violet)_10%,var(--surface))]",
    HANGOUTS: "ring-amber bg-[color-mix(in_oklab,var(--amber)_12%,var(--surface))]",
  } as const;
  return (
    <div className="space-y-4">
      <p className="text-ink-2">
        Pick any combination. Each mode is separate — being in Circle or Hangouts never means
        you&apos;re open to dating. You can change this anytime.
      </p>
      {MODES.map((m) => {
        const key = m.toLowerCase() as "spark" | "circle" | "hangouts";
        const on = v[key];
        return (
          <button
            key={m}
            type="button"
            role="checkbox"
            aria-checked={on}
            onClick={() => setV((s) => ({ ...s, [key]: !s[key] }))}
            className={cn(
              "w-full rounded-[24px] p-5 text-left ring-2 transition-all duration-200 active:scale-[0.99]",
              on ? tone[m] : "bg-surface ring-line",
            )}
          >
            <div className="flex items-center justify-between">
              <span className="display text-2xl font-semibold">{MODE_COPY[m].name}</span>
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full text-sm transition",
                  on ? "bg-ink text-bg" : "ring-line-strong ring-2",
                )}
                aria-hidden
              >
                {on ? "✓" : ""}
              </span>
            </div>
            <p className="text-ink-2 mt-1.5 text-[15px]">{MODE_COPY[m].blurb}</p>
          </button>
        );
      })}
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <Button
          size="lg"
          block
          loading={busy}
          disabled={!v.spark && !v.circle && !v.hangouts}
          onClick={() => save("/api/onboarding/modes", v, onDone)}
        >
          Continue
        </Button>
      </Nav>
    </div>
  );
}

// ───────────── Photos & verification ─────────────
export function Photos({ onDone, back }: StepProps) {
  const { data } = usePhotos();
  // Photos waiting for a person's review don't count until they're approved.
  const inReview = data?.items.filter((p) => p.verificationState === "REVIEW_REQUIRED").length ?? 0;
  const count = (data?.items.length ?? 0) - inReview;
  return (
    <div>
      <p className="text-ink-2 mb-5">
        Show who you are. Use recent photos where your face is clear in at least one.
      </p>
      <PhotoManager />
      {inReview > 0 && count < PHOTO_MIN ? (
        <p role="status" className="text-ink-2 mt-3 text-sm">
          {inReview === 1 ? "1 photo is" : `${inReview} photos are`} waiting for a person to review
          (no single clear face was found), so {inReview === 1 ? "it doesn't" : "they don't"} count
          yet. Add another clear photo of you to keep going.
        </p>
      ) : null}
      <Nav back={back}>
        <Button size="lg" block disabled={count < PHOTO_MIN} onClick={onDone}>
          {count < PHOTO_MIN ? `Add ${PHOTO_MIN - count} more` : "Continue"}
        </Button>
      </Nav>
    </div>
  );
}

export function Verify({ onDone, back }: StepProps) {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<{ eligibility: { photo: string } | null }>("/api/me"),
  });
  const photos = usePhotos();
  const items = photos.data?.items ?? [];
  const passed = me.data?.eligibility?.photo === "PASSED";
  // Photos added after an earlier check still need their own live check.
  const pending = items.filter((p) => p.verificationState === "PENDING").length;
  const approved = items.filter((p) => p.status === "APPROVED").length;
  const done = passed && pending === 0 && approved >= PHOTO_MIN;
  const loading = me.isLoading || photos.isLoading;
  return (
    <div>
      <p className="text-ink-2 mb-5">
        {passed && pending > 0
          ? `You added ${pending === 1 ? "a new photo" : `${pending} new photos`} since your last check. A quick live check confirms ${pending === 1 ? "it's" : "they're"} you.`
          : "Every profile on FLAMES is photo verified. It takes about ten seconds."}
      </p>
      {loading ? null : passed && pending === 0 ? (
        <Card>
          <p className="display text-2xl font-semibold">You&apos;re Photo Verified.</p>
          {approved < PHOTO_MIN ? (
            <div className="mt-2 space-y-3">
              <p className="text-ink-2 text-sm">
                {approved} of your photos {approved === 1 ? "is" : "are"} approved, and your
                profile needs {PHOTO_MIN}. Photos that didn&apos;t match, or that are waiting for a
                person to review, don&apos;t count. Add another clear photo of you, then verify it
                here.
              </p>
              <Button variant="secondary" block onClick={back}>
                Add photos
              </Button>
            </div>
          ) : null}
        </Card>
      ) : (
        <VerifyFlow
          onPassed={() => {
            void me.refetch();
            void photos.refetch();
          }}
        />
      )}
      <Nav back={back}>
        <Button size="lg" block disabled={!done} onClick={onDone}>
          Continue
        </Button>
      </Nav>
    </div>
  );
}

// ───────────── Prompts ─────────────
export function Prompts({
  own,
  catalog,
  onDone,
  back,
}: StepProps & { own: OwnProfile; catalog: Catalog }) {
  const initial = own.prompts.length ? own.prompts : [];
  const [answers, setAnswers] = useState<{ promptId: string; answer: string }[]>(
    initial.length === 3
      ? initial
      : [0, 1, 2].map((i) => initial[i] ?? { promptId: "", answer: "" }),
  );
  const { busy, error, save } = useSave();
  const used = new Set(answers.map((a) => a.promptId));
  const ready = answers.every((a) => a.promptId && a.answer.trim().length >= 2);
  return (
    <div className="space-y-5">
      <p className="text-ink-2">Prompts give people something real to respond to. Keep it you.</p>
      {answers.map((a, i) => (
        <Card key={i} className="space-y-3">
          <Field label={`Prompt ${i + 1}`}>
            {(p) => (
              <Select
                {...p}
                value={a.promptId}
                onChange={(e) =>
                  setAnswers((s) =>
                    s.map((x, j) => (j === i ? { ...x, promptId: e.target.value } : x)),
                  )
                }
              >
                <option value="">Choose a prompt…</option>
                {catalog.prompts.map((pr) => (
                  <option
                    key={pr.id}
                    value={pr.id}
                    disabled={used.has(pr.id) && pr.id !== a.promptId}
                  >
                    {pr.text}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Your answer" hint={`${a.answer.length}/${PROMPT_ANSWER_MAX}`}>
            {(p) => (
              <Textarea
                {...p}
                maxLength={PROMPT_ANSWER_MAX}
                value={a.answer}
                onChange={(e) =>
                  setAnswers((s) =>
                    s.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)),
                  )
                }
              />
            )}
          </Field>
        </Card>
      ))}
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <Button
          size="lg"
          block
          loading={busy}
          disabled={!ready}
          onClick={() => save("/api/onboarding/prompts", { answers }, onDone)}
        >
          Continue
        </Button>
      </Nav>
    </div>
  );
}

// ───────────── Interests ─────────────
export function Interests({
  own,
  catalog,
  onDone,
  back,
}: StepProps & { own: OwnProfile; catalog: Catalog }) {
  const [slugs, setSlugs] = useState<string[]>(own.interests);
  const [spots, setSpots] = useState<string[]>(own.hotspotIds);
  const { busy, error, save } = useSave();
  const groups = useMemo(() => {
    const g = new Map<string, Catalog["interests"]>();
    catalog.interests.forEach((i) => g.set(i.category, [...(g.get(i.category) ?? []), i]));
    return [...g.entries()];
  }, [catalog.interests]);
  const toggle = <T,>(arr: T[], v: T, max: number) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : arr.length >= max ? arr : [...arr, v];
  return (
    <div className="space-y-6">
      <p className="text-ink-2">
        Pick {INTERESTS_MIN}–{INTERESTS_MAX}. Shared interests power Circle and help Spark
        suggestions. <span className="text-ink font-medium">{slugs.length} selected.</span>
      </p>
      {groups.map(([cat, items]) => (
        <section key={cat}>
          <h2 className="text-ink-3 mb-2.5 text-xs font-semibold tracking-[0.14em] uppercase">
            {cat}
          </h2>
          <div className="flex flex-wrap gap-2">
            {items.map((i) => (
              <ToggleChip
                key={i.slug}
                selected={slugs.includes(i.slug)}
                onClick={() => setSlugs((s) => toggle(s, i.slug, INTERESTS_MAX))}
              >
                {i.label}
              </ToggleChip>
            ))}
          </div>
        </section>
      ))}
      <section>
        <h2 className="text-ink-3 mb-1 text-xs font-semibold tracking-[0.14em] uppercase">
          Favourite campus spots (optional)
        </h2>
        <p className="text-ink-2 mb-2.5 text-sm">
          Shown on your profile and used for date ideas. Up to 5.
        </p>
        <div className="flex flex-wrap gap-2">
          {catalog.hotspots.map((h) => (
            <ToggleChip
              key={h.id}
              selected={spots.includes(h.id)}
              onClick={() => setSpots((s) => toggle(s, h.id, 5))}
            >
              {h.name}
            </ToggleChip>
          ))}
        </div>
        {catalog.hotspots.some((h) => h.isDemo) ? (
          <p className="text-ink-3 mt-2 flex items-center gap-2 text-xs">
            <DemoBadge /> Placeholder spots — the real campus list is still to come.
          </p>
        ) : null}
      </section>
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <Button
          size="lg"
          block
          loading={busy}
          disabled={slugs.length < INTERESTS_MIN}
          onClick={() => save("/api/onboarding/interests", { slugs, hotspotIds: spots }, onDone)}
        >
          Continue
        </Button>
      </Nav>
    </div>
  );
}

// ───────────── Lifestyle ─────────────
type LEntry = {
  category: LifestyleKey;
  value: string | null;
  visibility: "PRIVATE" | "MATCH_ONLY" | "PUBLIC";
  matchingConsent: boolean;
};
export function Lifestyle({
  own,
  catalog,
  onDone,
  back,
}: StepProps & { own: OwnProfile; catalog: Catalog }) {
  const cats = LIFESTYLE_CATEGORIES.filter((c) => c !== "CANNABIS" || catalog.flags.cannabis);
  const [entries, setEntries] = useState<LEntry[]>(
    cats.map((c) => {
      const e = own.lifestyle.find((l) => l.category === c);
      return {
        category: c,
        value: e?.value ?? null,
        visibility: (e?.visibility as LEntry["visibility"]) ?? "PRIVATE",
        matchingConsent: e?.matchingConsent ?? false,
      };
    }),
  );
  const { busy, error, save } = useSave();
  const update = (c: LifestyleKey, patch: Partial<LEntry>) =>
    setEntries((s) =>
      s.map((e) => {
        if (e.category !== c) return e;
        const n = { ...e, ...patch };
        if (n.visibility === "PRIVATE") n.matchingConsent = false;
        return n;
      }),
    );
  return (
    <div className="space-y-4">
      <Card className="text-ink-2 text-[15px]">
        <strong className="text-ink">Entirely optional, and private by default.</strong> Private
        answers are never shown and never used for matching. Nothing here appears in notifications.
        Leaving something blank is treated as unknown — never as a yes or no.
      </Card>
      {entries.map((e) => {
        const def = LIFESTYLE_OPTIONS[e.category];
        return (
          <Card key={e.category} className="space-y-3">
            <Field label={def.label}>
              {(p) => (
                <Select
                  {...p}
                  value={e.value ?? ""}
                  onChange={(ev) => update(e.category, { value: ev.target.value || null })}
                >
                  <option value="">Skip</option>
                  {def.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {e.value ? (
              <>
                <div
                  role="radiogroup"
                  aria-label={`Who can see your ${def.label.toLowerCase()} answer`}
                  className="grid gap-2"
                >
                  {LIFESTYLE_VISIBILITY.map((v) => (
                    <label
                      key={v.value}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl p-3 ring-1 transition",
                        e.visibility === v.value ? "bg-surface-2 ring-line-strong" : "ring-line",
                      )}
                    >
                      <input
                        type="radio"
                        name={`vis-${e.category}`}
                        className="mt-1 accent-[var(--coral)]"
                        checked={e.visibility === v.value}
                        onChange={() => update(e.category, { visibility: v.value })}
                      />
                      <span>
                        <span className="block text-sm font-medium">{v.label}</span>
                        <span className="text-ink-3 block text-xs">{v.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <Toggle
                  checked={e.matchingConsent}
                  disabled={e.visibility === "PRIVATE"}
                  onChange={(v) => update(e.category, { matchingConsent: v })}
                  label="Use for compatibility"
                  description="Only if not private. You can turn this off anytime."
                />
              </>
            ) : null}
          </Card>
        );
      })}
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onDone}>
            Skip
          </Button>
          <Button
            size="lg"
            className="flex-[2]"
            loading={busy}
            onClick={() => save("/api/onboarding/lifestyle", { entries }, onDone)}
          >
            Save & continue
          </Button>
        </div>
      </Nav>
    </div>
  );
}

// ───────────── Preferences ─────────────
export function Preferences({
  own,
  catalog,
  onDone,
  back,
}: StepProps & { own: OwnProfile; catalog: Catalog }) {
  const spark = own.modes.find((m) => m.mode === "SPARK");
  const circle = own.modes.find((m) => m.mode === "CIRCLE");
  const [s, setS] = useState({
    seekingGenders: spark?.seekingGenders ?? [],
    ageMin: spark?.ageMin ?? 18,
    ageMax: spark?.ageMax ?? 30,
    intention: spark?.intention ?? "",
    dealbreakers: spark?.dealbreakers ?? [],
    dealbreakerUnknown: spark?.dealbreakerUnknown ?? "INCLUDE",
  });
  const [c, setC] = useState({ ageMin: circle?.ageMin ?? 18, ageMax: circle?.ageMax ?? 30 });
  const { busy, error, save } = useSave();
  const sparkOn = !!spark?.enabled;
  const cats = LIFESTYLE_CATEGORIES.filter((x) => x !== "CANNABIS" || catalog.flags.cannabis);
  const toggleDb = (category: string, value: string) =>
    setS((st) => {
      const existing = st.dealbreakers.find((d) => d.category === category);
      const exclude = existing
        ? existing.exclude.includes(value)
          ? existing.exclude.filter((v) => v !== value)
          : [...existing.exclude, value]
        : [value];
      const rest = st.dealbreakers.filter((d) => d.category !== category);
      return { ...st, dealbreakers: exclude.length ? [...rest, { category, exclude }] : rest };
    });

  async function submit() {
    if (sparkOn) {
      let ok = false;
      await save(
        "/api/onboarding/preferences",
        { mode: "SPARK", ...s, intention: s.intention || null },
        () => (ok = true),
      );
      if (!ok) return;
    }
    await save(
      "/api/onboarding/preferences",
      { mode: "CIRCLE", seekingGenders: [], ...c, dealbreakers: [] },
      onDone,
    );
  }

  return (
    <div className="space-y-5">
      {sparkOn ? (
        <Card className="space-y-4">
          <h2 className="display text-coral-ink text-xl font-semibold">Spark</h2>
          <div>
            <p className="mb-2 text-sm font-medium">I&apos;d like to meet</p>
            <div className="flex flex-wrap gap-2">
              {GENDERS.map((g) => (
                <ToggleChip
                  key={g}
                  selected={s.seekingGenders.includes(g)}
                  onClick={() =>
                    setS((st) => ({
                      ...st,
                      seekingGenders: st.seekingGenders.includes(g)
                        ? st.seekingGenders.filter((x) => x !== g)
                        : [...st.seekingGenders, g],
                    }))
                  }
                >
                  {GENDER_LABEL[g]}
                </ToggleChip>
              ))}
            </div>
          </div>
          <AgeRange
            min={s.ageMin}
            max={s.ageMax}
            onChange={(ageMin, ageMax) => setS((st) => ({ ...st, ageMin, ageMax }))}
          />
          <Field label="Looking for (optional)">
            {(p) => (
              <Select
                {...p}
                value={s.intention}
                onChange={(e) => setS((st) => ({ ...st, intention: e.target.value }))}
              >
                <option value="">Prefer not to say</option>
                {INTENTIONS.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <details className="bg-surface-2 rounded-2xl p-4">
            <summary className="tap flex cursor-pointer items-center text-sm font-semibold">
              Dealbreakers (optional)
            </summary>
            <p className="text-ink-3 mt-2 text-xs">
              Only applied to answers people chose to share for matching. Unknown answers are{" "}
              {s.dealbreakerUnknown === "INCLUDE" ? "included" : "excluded"}.
            </p>
            {cats.map((cat) => (
              <div key={cat} className="mt-3">
                <p className="mb-1.5 text-sm font-medium">
                  Hide people whose {LIFESTYLE_OPTIONS[cat].label.toLowerCase()} is
                </p>
                <div className="flex flex-wrap gap-2">
                  {LIFESTYLE_OPTIONS[cat].options
                    .filter((o) => o.value !== "prefer_not_to_say")
                    .map((o) => (
                      <ToggleChip
                        key={o.value}
                        selected={
                          !!s.dealbreakers
                            .find((d) => d.category === cat)
                            ?.exclude.includes(o.value)
                        }
                        onClick={() => toggleDb(cat, o.value)}
                      >
                        {o.label}
                      </ToggleChip>
                    ))}
                </div>
              </div>
            ))}
            <Toggle
              checked={s.dealbreakerUnknown === "EXCLUDE"}
              onChange={(v) =>
                setS((st) => ({ ...st, dealbreakerUnknown: v ? "EXCLUDE" : "INCLUDE" }))
              }
              label="Also hide people who haven't shared"
              description="Off by default. Not sharing isn't a yes or a no."
            />
          </details>
        </Card>
      ) : null}
      <Card className="space-y-4">
        <h2 className="display text-violet-ink text-xl font-semibold">Circle</h2>
        <AgeRange
          min={c.ageMin}
          max={c.ageMax}
          onChange={(ageMin, ageMax) => setC({ ageMin, ageMax })}
        />
      </Card>
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <Button
          size="lg"
          block
          loading={busy}
          disabled={sparkOn && s.seekingGenders.length === 0}
          onClick={submit}
        >
          Continue
        </Button>
      </Nav>
    </div>
  );
}

function AgeRange({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Age from">
        {(p) => (
          <Input
            {...p}
            type="number"
            min={18}
            max={99}
            value={min}
            onChange={(e) => onChange(Math.max(18, Number(e.target.value) || 18), max)}
          />
        )}
      </Field>
      <Field label="Age to">
        {(p) => (
          <Input
            {...p}
            type="number"
            min={18}
            max={99}
            value={max}
            onChange={(e) => onChange(min, Math.min(99, Number(e.target.value) || 18))}
          />
        )}
      </Field>
    </div>
  );
}

// ───────────── Privacy ─────────────
export function Privacy({ own, onDone, back }: StepProps & { own: OwnProfile }) {
  const [v, setV] = useState({
    sparkIncognito: own.modes.find((m) => m.mode === "SPARK")?.incognito ?? false,
    circleIncognito: own.modes.find((m) => m.mode === "CIRCLE")?.incognito ?? false,
    readReceipts: true,
  });
  const { busy, error, save } = useSave();
  return (
    <div>
      <Card className="divide-line divide-y">
        <Toggle
          checked={v.sparkIncognito}
          onChange={(x) => setV((s) => ({ ...s, sparkIncognito: x }))}
          label="Incognito in Spark"
          description="Only people you like can see you. Free, always."
        />
        <Toggle
          checked={v.circleIncognito}
          onChange={(x) => setV((s) => ({ ...s, circleIncognito: x }))}
          label="Incognito in Circle"
          description="Only people you send requests to can see you."
        />
        <Toggle
          checked={v.readReceipts}
          onChange={(x) => setV((s) => ({ ...s, readReceipts: x }))}
          label="Read receipts"
          description="Reciprocal — you only see others' if yours are on."
        />
      </Card>
      <p className="text-ink-2 mt-4 text-sm">
        You can block, report, pause or delete your account at any time from Settings.
      </p>
      {error ? (
        <p role="alert" className="text-danger-ink mt-3 text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav back={back}>
        <Button
          size="lg"
          block
          loading={busy}
          onClick={() => save("/api/onboarding/privacy", v, onDone)}
        >
          Continue
        </Button>
      </Nav>
    </div>
  );
}

// ───────────── Finish ─────────────
export function Finish({ goTo }: { goTo: (s: OnboardingStep) => void }) {
  const router = useRouter();
  const me = useQuery({
    queryKey: ["me-finish"],
    queryFn: () =>
      api<{ checklist: { step: OnboardingStep; ok: boolean; message: string }[] }>("/api/me"),
  });
  const { busy, error, save } = useSave();
  const missing = me.data?.checklist.filter((c) => !c.ok) ?? [];
  return (
    <div className="space-y-4">
      {missing.length ? (
        <>
          <p className="text-ink-2">Almost there. A few things still need attention:</p>
          <ul className="space-y-2">
            {missing.map((m) => (
              <li key={m.step}>
                <button
                  className="tap bg-surface ring-line flex w-full items-center justify-between rounded-2xl p-4 text-left ring-1"
                  onClick={() => goTo(m.step)}
                >
                  <span>{m.message}</span>
                  <span aria-hidden>→</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Card>
          <p className="display text-2xl font-semibold">Looking good.</p>
          <p className="text-ink-2 mt-1">Publish your profile to start discovering people.</p>
        </Card>
      )}
      {error ? (
        <p role="alert" className="text-danger-ink text-sm font-medium">
          {error}
        </p>
      ) : null}
      <Nav>
        <Button
          size="lg"
          block
          loading={busy}
          disabled={me.isLoading || missing.length > 0}
          onClick={() => save("/api/onboarding/complete", {}, () => router.replace("/discover"))}
        >
          Publish my profile
        </Button>
      </Nav>
    </div>
  );
}
