import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";

/** The owner's own editable profile, including their private fields. Only ever for the owner. */
export const GET = route(async () => {
  const { userId } = await requireUser();
  const [profile, modes, prompts, interests, hotspots, lifestyle] = await Promise.all([
    db.profile.findUnique({ where: { userId } }),
    db.modePreference.findMany({ where: { userId } }),
    db.promptAnswer.findMany({ where: { userId }, orderBy: { sortOrder: "asc" } }),
    db.userInterest.findMany({ where: { userId }, include: { interest: true } }),
    db.profileHotspot.findMany({ where: { userId } }),
    db.lifestylePreference.findMany({ where: { userId } }),
  ]);
  return {
    profile: profile && {
      displayName: profile.displayName,
      dob: profile.dob.toISOString().slice(0, 10),
      pronouns: profile.pronouns,
      gender: profile.gender,
      genderSelfDescription: profile.genderSelfDescription,
      course: profile.course,
      branch: profile.branch,
      graduationYear: profile.graduationYear,
    },
    modes: modes.map((m) => ({
      mode: m.mode,
      enabled: m.enabled,
      paused: m.paused,
      incognito: m.visibility === "INCOGNITO",
      seekingGenders: m.seekingGenders,
      ageMin: m.ageMin,
      ageMax: m.ageMax,
      intention: m.intention,
      dealbreakers: m.dealbreakers,
      dealbreakerUnknown: m.dealbreakerUnknown,
    })),
    prompts: prompts.map((p) => ({ promptId: p.promptId, answer: p.answer })),
    interests: interests.map((i) => i.interest.slug),
    hotspotIds: hotspots.map((h) => h.hotspotId),
    lifestyle: lifestyle.map((l) => ({
      category: l.category,
      value: l.value,
      visibility: l.visibility,
      matchingConsent: l.matchingConsent,
    })),
  };
});
