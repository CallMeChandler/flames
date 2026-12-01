import { route } from "@/lib/http/handler";
import { loadActorState, requireUser } from "@/lib/authorization/actor";
import { onboardingChecklist } from "@/lib/services/onboarding";
import { ACCESS_MESSAGES } from "@/lib/eligibility/rules";
import { env } from "@/lib/env";

export const GET = route(async () => {
  const { userId, email } = await requireUser();
  const s = await loadActorState(userId);
  return {
    userId,
    email,
    demoMode: env().DEMO_MODE,
    profile: s.profile && {
      displayName: s.profile.displayName,
      status: s.profile.status,
      onboardingStep: s.profile.onboardingStep,
      onboardingCompleted: !!s.profile.onboardingCompletedAt,
    },
    eligibility: s.eligibility && {
      age: s.eligibility.ageStatus,
      campus: s.eligibility.campusStatus,
      photo: s.eligibility.photoStatus,
    },
    modes: s.modes.map((m) => ({
      mode: m.mode,
      enabled: m.enabled,
      paused: m.paused,
      incognito: m.visibility === "INCOGNITO",
    })),
    access: s.access.ok
      ? { ok: true }
      : { ok: false, reason: s.access.reason, message: ACCESS_MESSAGES[s.access.reason] },
    staffRole: s.staffRole,
    checklist: s.profile ? await onboardingChecklist(userId) : [],
  };
});
