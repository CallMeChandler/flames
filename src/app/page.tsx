import Link from "next/link";
import { Logo, Mark } from "@/components/brand/mark";
import { FlamesGame } from "@/components/motion/flames-game";
import { Sticker } from "@/components/paper/sticker";
import { Tape } from "@/components/paper/tape";
import { buttonClass } from "@/components/ui/button-class";

const MODES = [
  {
    name: "Spark",
    paper: "bg-chart-pink md:-rotate-2",
    copy: "Dating. Read someone's page, peel a sticker and stick it on the photo or answer you like. You only match if they like you back.",
  },
  {
    name: "Circle",
    paper: "bg-chart-lilac md:translate-y-6 md:rotate-1",
    copy: "Friends, and nothing else. Being in Circle never hints that you're interested in someone.",
  },
  {
    name: "Hangouts",
    paper: "bg-chart-yellow md:-translate-y-1 md:rotate-2",
    copy: "Small plans at campus spots, pinned to a notice board. Tear off a tab to join, or put up your own.",
  },
];

const RULES = [
  "No live location, ever. Hangouts use public campus spots, not GPS.",
  "Your crush list is secret. Nobody finds out unless they picked you too.",
  "Lifestyle answers are private unless you choose to show them.",
  "No public counts, leaderboards or confession pages, and no messages from strangers.",
  "Photo Verified means someone's photos match a live selfie. It doesn't check age or enrollment, and we don't keep the selfie.",
];

export default function Landing() {
  return (
    <main id="main" className="min-h-dvh overflow-x-clip">
      <header className="pt-safe mx-auto flex max-w-6xl items-center justify-between px-5 py-5 [--safe-min:1.25rem]">
        <Logo />
        <Link href="/sign-in" className={buttonClass("ink", "sm")}>
          Sign in
        </Link>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-6 pb-20 md:grid-cols-[1.15fr_1fr] md:pt-14">
        <div>
          <h1 className="display text-[clamp(4rem,19vw,6rem)] leading-[0.88] lg:text-[7.4rem]">
            More than
            <br />
            <span className="bg-chart-yellow text-night -ml-2 inline-block -rotate-2 rounded-[10px] px-3 pt-1 pb-3 whitespace-nowrap">
              a match.
            </span>
          </h1>
          <p className="text-ink-2 mt-7 max-w-md text-lg leading-relaxed">
            Dating, friends and campus plans for BIT Mesra students, 18+. It started on the last
            page of a notebook, so go on. Play a round.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/sign-in" className={buttonClass("primary", "lg")}>
              Make your page
            </Link>
            <a href="#privacy" className={buttonClass("ghost", "lg")}>
              What we keep private
            </a>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[420px] md:rotate-2">
          <Tape className="-top-3 left-1/2 -translate-x-1/2 -rotate-2" />
          <FlamesGame />
          <span className="absolute -top-9 -right-1 z-10 md:-right-8">
            <Sticker slug="wah" size={78} />
          </span>
          <span className="absolute -bottom-10 -left-2 z-10 md:-left-10">
            <Sticker slug="chai" size={74} />
          </span>
        </div>
      </section>

      <section aria-labelledby="modes" className="mx-auto max-w-6xl px-5 pb-24">
        <h2 id="modes" className="display max-w-xl text-[2.6rem] leading-[1.02] md:text-6xl">
          Three sections. Open only the ones you want.
        </h2>
        <div className="mt-10 grid md:grid-cols-3">
          {MODES.map((m) => (
            <article
              key={m.name}
              className={`on-paper shadow-lift rounded-paper -mt-3 p-7 pb-12 first:mt-0 md:mt-0 md:min-h-[340px] ${m.paper}`}
            >
              <h3 className="display text-5xl">{m.name}</h3>
              <p className="mt-4 text-[17px] leading-relaxed">{m.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="privacy" aria-labelledby="privacy-h" className="bg-night py-20 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 id="privacy-h" className="display text-[2.8rem] leading-[1.02] md:text-6xl">
              Notes stay between the people they&apos;re for.
            </h2>
            <p className="mt-5 max-w-sm text-white/80">
              Blocking someone hides you from each other everywhere, straight away. You can pause,
              go incognito or delete your account whenever you like.
            </p>
          </div>
          <ul className="hand text-chart-yellow space-y-5 text-2xl leading-snug font-bold">
            {RULES.map((n) => (
              <li key={n} className="flex gap-4">
                <Mark size={22} variant="mono" title="" className="mt-1.5 shrink-0" />
                <span>{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="install" className="mx-auto max-w-6xl px-5 py-20">
        <h2 id="install" className="display text-[2.6rem] leading-[1.02]">
          Install it like an app
        </h2>
        <div className="mt-7 grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="text-lg font-semibold">iPhone, in Safari</h3>
            <p className="text-ink-2 mt-1.5">
              Tap the Share button, then <strong>Add to Home Screen</strong>. Notifications need iOS
              16.4 or later and the installed app.
            </p>
          </div>
          <div>
            <h3 className="text-lg font-semibold">Android, in Chrome</h3>
            <p className="text-ink-2 mt-1.5">
              Open the menu and choose <strong>Install app</strong> or{" "}
              <strong>Add to Home screen</strong>.
            </p>
          </div>
        </div>
      </section>

      <footer className="pb-safe border-line border-t">
        <div className="text-ink-2 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm">
          <span>FLAMES is only for adults aged 18 and over.</span>
          <nav className="flex gap-5">
            <Link href="/guidelines" className="hover:text-ink underline-offset-4 hover:underline">
              Community guidelines
            </Link>
            <Link href="/privacy" className="hover:text-ink underline-offset-4 hover:underline">
              Privacy
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
