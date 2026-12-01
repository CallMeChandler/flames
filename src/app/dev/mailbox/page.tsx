import { notFound } from "next/navigation";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dev mailbox" };

/** LOCAL DEVELOPMENT ONLY. 404 unless DEMO_MODE with the dev email adapter outside production. */
export default async function DevMailbox() {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.DEMO_MODE !== "true" ||
    (process.env.EMAIL_PROVIDER ?? "dev") !== "dev"
  )
    notFound();
  const mails = await db.devEmail.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
  return (
    <main id="main" className="mx-auto max-w-2xl p-6">
      <p className="bg-ink text-bg inline-block rounded-md px-2 py-1 font-mono text-xs">
        DEV ONLY · captured email
      </p>
      <h1 className="display mt-4 text-3xl font-semibold">Dev mailbox</h1>
      <p className="text-ink-2 mt-1">
        Outgoing email is captured here in demo mode. Nothing is sent.
      </p>
      <ul className="mt-6 space-y-3">
        {mails.length === 0 ? <li className="text-ink-3">No mail yet.</li> : null}
        {mails.map((m) => (
          <li key={m.id} className="bg-surface ring-line rounded-2xl p-4 ring-1">
            <div className="text-ink-3 text-xs">
              {m.createdAt.toISOString()} → {m.to}
            </div>
            <div className="mt-1 font-semibold">{m.subject}</div>
            <pre className="text-ink-2 mt-2 font-sans text-sm whitespace-pre-wrap">{m.text}</pre>
          </li>
        ))}
      </ul>
    </main>
  );
}
