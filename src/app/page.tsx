import Link from "next/link";
import { Logo, Mark } from "@/components/brand/mark";
import { HeroMark } from "@/components/brand/hero-mark";

const PILLARS = [
  {
    name: "Spark",
    tone: "bg-coral",
    ink: "text-coral-ink",
    copy: "Dating built around photos and prompts. Like something specific, add a line, and only match when it's mutual.",
  },
  {
    name: "Circle",
    tone: "bg-violet",
    ink: "text-violet-ink",
    copy: "Find friends who share your interests. Strictly platonic — being in Circle never signals romantic interest.",
  },
  {
    name: "Hangouts",
    tone: "bg-amber",
    ink: "text-amber-ink",
    copy: "Small plans at campus spots, scheduled or spontaneous. Join, host, or just see what's on.",
  },
];

const NEVER = [
  "No live location — ever. Hangouts use curated public spots, not GPS.",
  "Your crush list is confidential. Nobody learns about it unless it's mutual.",
  "Lifestyle details are private by default and never appear in notifications.",
  "No public rejection counts, leaderboards, confession feeds or unsolicited DMs.",
  "Photo Verified means your photos match a live selfie — it doesn't check age or enrollment, and we don't keep your selfie.",
];

export default function Landing() {
  return (
    <main id="main" className="min-h-dvh overflow-x-clip">
      <header className="pt-safe mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Link
          href="/sign-in"
          className="bg-ink text-bg inline-flex h-11 items-center rounded-2xl px-5 text-[15px] font-medium transition-opacity hover:opacity-90"
        >
          Sign in
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-6 pb-16 md:grid-cols-[1.1fr_1fr] md:pt-16">
        <div>
          <p className="bg-surface text-ink-2 ring-line mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide ring-1">
            <span className="bg-coral size-1.5 rounded-full" aria-hidden /> For adult BIT Mesra
            students · 18+
          </p>
          <h1 className="display text-[3.25rem] leading-[0.95] font-semibold sm:text-7xl">
            More than <br />
            <em className="text-coral-ink font-medium italic">a match.</em>
          </h1>
          <p className="text-ink-2 mt-6 max-w-md text-lg leading-relaxed">
            Dating, friendship and campus plans — three separate modes you switch on only if you
            want them. Private by default, mutual by design.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/sign-in"
              className="bg-coral-fill text-on-accent inline-flex h-14 items-center rounded-[20px] px-7 text-base font-semibold shadow-[0_10px_30px_-10px_var(--coral)] transition hover:brightness-105"
            >
              Get started
            </Link>
            <a
              href="#privacy"
              className="text-ink ring-line-strong hover:bg-surface inline-flex h-14 items-center rounded-[20px] px-5 text-base font-medium ring-1"
            >
              How privacy works
            </a>
          </div>
        </div>
        <HeroMark />
      </section>

      <section aria-labelledby="modes" className="mx-auto max-w-6xl px-5 pb-20">
        <h2 id="modes" className="sr-only">
          Three modes
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {PILLARS.map((p, i) => (
            <article
              key={p.name}
              className="bg-surface shadow-soft ring-line relative overflow-hidden rounded-[28px] p-7 ring-1"
            >
              <div
                className={`absolute -top-10 -right-10 size-32 rounded-full opacity-25 blur-2xl ${p.tone}`}
                aria-hidden
              />
              <span className="text-ink-3 font-mono text-xs">0{i + 1}</span>
              <h3 className={`display mt-3 text-3xl font-semibold ${p.ink}`}>{p.name}</h3>
              <p className="text-ink-2 mt-3 leading-relaxed">{p.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="privacy" aria-labelledby="privacy-h" className="bg-ink text-bg py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-[1fr_1.3fr]">
          <div>
            <Mark size={44} variant="inverse" />
            <h2 id="privacy-h" className="display mt-6 text-4xl leading-tight font-semibold">
              Built so you stay in control.
            </h2>
            <p className="text-bg/75 mt-4 max-w-sm">
              Every profile you see has passed photo verification. Blocks work everywhere,
              instantly. You can pause, go incognito or delete your account at any time.
            </p>
          </div>
          <ul className="space-y-4">
            {NEVER.map((n) => (
              <li key={n} className="flex gap-4 rounded-2xl bg-white/5 p-5 ring-1 ring-white/10">
                <span aria-hidden className="bg-coral mt-1 size-2 shrink-0 rounded-full" />
                <span className="text-bg/90 leading-relaxed">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="install" className="mx-auto max-w-6xl px-5 py-20">
        <h2 id="install" className="display text-3xl font-semibold">
          Install it like an app
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="bg-surface ring-line rounded-[22px] p-6 ring-1">
            <h3 className="font-semibold">iPhone (Safari)</h3>
            <p className="text-ink-2 mt-2">
              Tap the Share button, then <strong>Add to Home Screen</strong>. Notifications on iOS
              need iOS 16.4+ and the installed app.
            </p>
          </div>
          <div className="bg-surface ring-line rounded-[22px] p-6 ring-1">
            <h3 className="font-semibold">Android (Chrome)</h3>
            <p className="text-ink-2 mt-2">
              Open the ⋮ menu and choose <strong>Install app</strong> or{" "}
              <strong>Add to Home screen</strong>.
            </p>
          </div>
        </div>
      </section>

      <footer className="pb-safe border-line border-t">
        <div className="text-ink-3 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm">
          <span>FLAMES is for adults (18+) only. Pre-release build — not open to the public.</span>
          <nav className="flex gap-5">
            <Link href="/guidelines" className="hover:text-ink">
              Community guidelines
            </Link>
            <Link href="/privacy" className="hover:text-ink">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
