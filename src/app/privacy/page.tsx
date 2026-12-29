import Link from "next/link";
import { Logo } from "@/components/brand/mark";

export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <main id="main" className="pt-safe pb-safe mx-auto max-w-2xl px-5 py-6 [--safe-min:1.5rem]">
      <Link href="/" aria-label="FLAMES home">
        <Logo />
      </Link>
      <p className="bg-ink text-bg mt-10 inline-block rounded-md px-2 py-1 font-mono text-xs">
        Draft, waiting for legal review
      </p>
      <h1 className="display mt-3 text-4xl">Privacy, in plain words</h1>
      <div className="text-ink-2 mt-6 space-y-5 leading-relaxed">
        <p>
          <strong className="text-ink">What we collect.</strong> Your email (to sign in), first
          name, date of birth (private, only your age is shown), optional profile details, photos,
          prompts, interests, optional lifestyle answers, and the messages you send.
        </p>
        <p>
          <strong className="text-ink">Photo verification.</strong> A live selfie check is processed
          by Amazon Web Services on our behalf and compared only with your own photos. We keep the
          result, not the video, the reference frame or any face template. It does not verify your
          age or enrollment.
        </p>
        <p>
          <strong className="text-ink">Private by default.</strong> Lifestyle answers start private
          and are never used unless you choose. Your crush list is never shown to anyone unless
          it&apos;s mutual. We never collect your live location.
        </p>
        <p>
          <strong className="text-ink">Notifications.</strong> Push and in-app notifications are
          generic and never contain names, message text, crushes or lifestyle details.
        </p>
        <p>
          <strong className="text-ink">Moderation.</strong> Staff don&apos;t browse private
          messages. If you report someone, only the messages you select are shared with moderators.
          Staff actions are logged.
        </p>
        <p>
          <strong className="text-ink">Bans.</strong> If we ban someone, we keep the banned email
          address even after they delete their account, so they can&apos;t sign up again. We
          don&apos;t ban by IP address.
        </p>
        <p>
          <strong className="text-ink">Your controls.</strong> Pause, go incognito, withdraw
          consents, download your data or delete your account at any time in Settings.
        </p>
        <p className="text-ink-3 text-sm">
          The full privacy notice, retention schedule and contact details will be published here
          before any public launch.
        </p>
      </div>
    </main>
  );
}
