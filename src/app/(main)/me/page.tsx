import { buttonClass } from "@/components/ui/button-class";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSessionUser } from "@/lib/authorization/actor";
import { profileCards } from "@/lib/services/profile-dto";
import { PageHeader } from "@/components/ui/states";
import { PreviewToggle } from "./preview";
import { EditLinks, MeHero } from "./hero";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile" };

export default async function MePage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  // Preview uses the same public DTO others see (PUBLIC lifestyle only).
  const [card] = await profileCards([user.userId]);
  return (
    <div>
      <PageHeader
        title="Your page"
        right={
          <Link href="/settings" className={buttonClass("secondary", "md")}>
            Settings
          </Link>
        }
      />
      {card ? <MeHero card={card} /> : null}
      <div className="mt-5 space-y-5 px-5">
        <EditLinks />
        {card ? <PreviewToggle card={card} /> : null}
      </div>
    </div>
  );
}
