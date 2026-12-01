import Link from "next/link";
import { Mark } from "@/components/brand/mark";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Mark size={56} className="mx-auto" />
        <h1 className="display mt-6 text-3xl font-semibold">Nothing here.</h1>
        <p className="text-ink-2 mt-2">
          This page doesn&apos;t exist, or it isn&apos;t available to you.
        </p>
        <Link
          href="/app"
          className="bg-ink text-bg mt-6 inline-flex h-11 items-center rounded-2xl px-5 font-medium"
        >
          Back to FLAMES
        </Link>
      </div>
    </main>
  );
}
