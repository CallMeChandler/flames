import { redirect } from "next/navigation";
import { getSessionUser, loadActorState } from "@/lib/authorization/actor";
import { ACCESS_MESSAGES } from "@/lib/eligibility/rules";
import { AppShell } from "@/components/shell/app-shell";
import { Gate } from "@/components/shell/gate";

export const dynamic = "force-dynamic";

/**
 * UX routing only — not a security boundary. Every API call re-checks session, eligibility
 * and authorization server-side.
 */
export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const s = await loadActorState(user.userId);
  if (!s.profile || !s.profile.onboardingCompletedAt) redirect("/onboarding");
  if (!s.access.ok)
    return (
      <Gate
        reason={s.access.reason}
        message={ACCESS_MESSAGES[s.access.reason]}
        isStaff={!!s.staffRole}
      />
    );
  return (
    <AppShell
      modes={s.modes.filter((m) => m.enabled).map((m) => m.mode)}
      isStaff={!!s.staffRole}
      demo={process.env.DEMO_MODE === "true"}
    >
      {children}
    </AppShell>
  );
}
