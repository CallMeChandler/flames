import { redirect } from "next/navigation";
import { getSessionUser, loadActorState } from "@/lib/authorization/actor";
import { Wizard } from "@/components/onboarding/wizard";

export const metadata = { title: "Set up your profile" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const s = await loadActorState(user.userId);
  if (s.profile?.onboardingCompletedAt) redirect("/discover");
  const denied = s.eligibility?.ageStatus === "DENIED";
  return <Wizard initialStep={s.profile?.onboardingStep ?? "details"} denied={denied} />;
}
