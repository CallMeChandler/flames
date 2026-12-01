import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/authorization/actor";
import { profileCards } from "@/lib/services/profile-dto";
import { PageHeader } from "@/components/ui/states";
import { PreviewToggle } from "./preview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

export default async function MePage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  // Preview uses the same public DTO others see (PUBLIC lifestyle only).
  const [card] = await profileCards([user.userId]);
  const links = [
    ["/settings/profile", "Edit details"],
    ["/settings/photos", "Photos & verification"],
    ["/settings/prompts", "Prompts"],
    ["/settings/interests", "Interests & spots"],
    ["/settings/lifestyle", "Lifestyle & vibe"],
    ["/settings/preferences", "Preferences"],
  ] as const;
  return (
    <div>
      <PageHeader
        title={card?.displayName ?? "You"}
        subtitle="This is how others see your profile."
        right={
          <Link
            href="/settings"
            className="bg-surface ring-line inline-flex h-11 items-center rounded-2xl px-4 font-medium ring-1"
          >
            Settings
          </Link>
        }
      />
      <div className="space-y-5 px-5">
        <nav aria-label="Edit profile" className="grid grid-cols-2 gap-2">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className="bg-surface ring-line hover:bg-surface-2 flex min-h-14 items-center rounded-2xl px-4 text-[15px] font-medium ring-1"
            >
              {label}
            </Link>
          ))}
        </nav>
        {card ? <PreviewToggle card={card} /> : null}
      </div>
    </div>
  );
}
