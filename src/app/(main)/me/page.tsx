import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/authorization/actor";
import { profileCards } from "@/lib/services/profile-dto";
import { PageHeader } from "@/components/ui/states";
import { PreviewToggle } from "./preview";
import { EditTiles, MeHero } from "./hero";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

export default async function MePage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  // Preview uses the same public DTO others see (PUBLIC lifestyle only).
  const [card] = await profileCards([user.userId]);
  const links = [
    ["/settings/profile", "Edit details", "✎"],
    ["/settings/photos", "Photos & verification", "◐"],
    ["/settings/prompts", "Prompts", "❝"],
    ["/settings/interests", "Interests & spots", "✦"],
    ["/settings/lifestyle", "Lifestyle & vibe", "☾"],
    ["/settings/preferences", "Preferences", "⚙"],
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
      {card ? <MeHero card={card} /> : null}
      <div className="mt-5 space-y-5 px-5">
        <EditTiles links={links} />
        {card ? <PreviewToggle card={card} /> : null}
      </div>
    </div>
  );
}
