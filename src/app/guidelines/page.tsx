import Link from "next/link";
import { Logo } from "@/components/brand/mark";

export const metadata = { title: "Community guidelines" };

const RULES = [
  ["Adults only", "FLAMES is for people aged 18 and over. Report anyone who may be under 18."],
  ["Be yourself", "Use your own recent photos. Impersonation and catfishing lead to removal."],
  [
    "Consent first",
    "No unsolicited explicit content. Sharing intimate images without consent is a serious violation and may be reported to authorities.",
  ],
  [
    "Respect a no",
    "Unmatching, declining or ignoring is an answer. Don't pursue people across modes or platforms.",
  ],
  ["No harassment or hate", "Threats, bullying, slurs and targeted harassment aren't allowed."],
  [
    "No dealing or sourcing",
    "No buying, selling or sourcing drugs, alcohol or tobacco here, and no plans built around drugs or alcohol. A sutta break is for company only. Lifestyle tags are for compatibility only.",
  ],
  [
    "Meet safely",
    "Use public campus spots. Tell a friend where you're going. Leave whenever you want.",
  ],
  ["Circle is platonic", "Friend requests and circles never imply romantic interest."],
];

export default function Guidelines() {
  return (
    <main id="main" className="pt-safe pb-safe mx-auto max-w-2xl px-5 py-6 [--safe-min:1.5rem]">
      <Link href="/" aria-label="FLAMES home">
        <Logo />
      </Link>
      <h1 className="display mt-10 text-4xl">Community guidelines</h1>
      <p className="text-ink-2 mt-3">
        Short version: be kind, be real, take no for an answer. Breaking these can lead to warnings,
        suspension or removal. You can appeal moderation decisions from Settings.
      </p>
      <ol className="mt-8 space-y-4">
        {RULES.map(([t, d], i) => (
          <li key={t} className="bg-surface shadow-soft rounded-paper p-5">
            <span className="text-ink-3 font-mono text-xs">0{i + 1}</span>
            <h2 className="mt-1 text-lg font-semibold">{t}</h2>
            <p className="text-ink-2 mt-1">{d}</p>
          </li>
        ))}
      </ol>
      <section className="bg-ink text-bg rounded-paper mt-10 p-6">
        <h2 className="text-lg font-semibold">If you feel unsafe</h2>
        <p className="text-bg/80 mt-2">
          Leave the situation and contact local emergency services if you&apos;re in danger. Then
          block and report the person in the app. Reports are confidential. (Campus safety contacts
          will be listed here before launch.)
        </p>
      </section>
    </main>
  );
}
