import "server-only";
import { db } from "@/lib/db";
import { ageOn } from "@/lib/eligibility/rules";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { LIFESTYLE_OPTIONS, type LifestyleKey } from "@/lib/validation/domain";
import { cannabisEnabled } from "./onboarding";

/** Explicit allowlist of what other members may see. No DOB, email, eligibility internals or gender. */
export type ProfileCard = {
  userId: string;
  displayName: string;
  age: number;
  pronouns: string | null;
  course: string | null;
  branch: string | null;
  graduationYear: number | null;
  photoVerified: boolean;
  photos: { id: string; url: string }[];
  prompts: { id: string; question: string; answer: string }[];
  interests: { slug: string; label: string }[];
  hotspots: { id: string; name: string }[];
  lifestyle: { category: LifestyleKey; label: string; value: string }[];
  isDemo: boolean;
};

/** `connected` = active match (Spark) or friendship (Circle) — unlocks MATCH_ONLY lifestyle fields. */
export async function profileCards(
  userIds: string[],
  opts: { connected?: Set<string> } = {},
): Promise<ProfileCard[]> {
  if (userIds.length === 0) return [];
  const [profiles, photos, prompts, interests, hotspots, lifestyle, elig] = await Promise.all([
    db.profile.findMany({ where: { userId: { in: userIds } } }),
    db.photo.findMany({
      where: { ownerId: { in: userIds }, status: "APPROVED" },
      orderBy: { sortOrder: "asc" },
    }),
    db.promptAnswer.findMany({
      where: { userId: { in: userIds }, moderation: "APPROVED" },
      include: { prompt: { select: { text: true } } },
      orderBy: { sortOrder: "asc" },
    }),
    db.userInterest.findMany({ where: { userId: { in: userIds } }, include: { interest: true } }),
    db.profileHotspot.findMany({
      where: { userId: { in: userIds }, hotspot: { active: true } },
      include: { hotspot: true },
    }),
    db.lifestylePreference.findMany({
      where: {
        userId: { in: userIds },
        visibility: { in: ["PUBLIC", "MATCH_ONLY"] },
        value: { not: null },
      },
    }),
    db.eligibility.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, photoStatus: true },
    }),
  ]);
  const s = storage();
  const allowCannabis = cannabisEnabled();
  const byId = new Map(profiles.map((p) => [p.userId, p]));
  const cards: ProfileCard[] = [];
  for (const id of userIds) {
    const p = byId.get(id);
    if (!p) continue;
    const ownPhotos = photos.filter((x) => x.ownerId === id);
    cards.push({
      userId: id,
      displayName: p.displayName,
      age: ageOn(p.dob),
      pronouns: p.pronouns,
      course: p.course,
      branch: p.branch,
      graduationYear: p.graduationYear,
      photoVerified: elig.find((e) => e.userId === id)?.photoStatus === "PASSED",
      photos: await Promise.all(
        ownPhotos.map(async (ph) => ({
          id: ph.id,
          url: await s.readUrl(ph.objectKey, READ_URL_TTL),
        })),
      ),
      prompts: prompts
        .filter((x) => x.userId === id)
        .map((x) => ({ id: x.id, question: x.prompt.text, answer: x.answer })),
      interests: interests
        .filter((x) => x.userId === id)
        .map((x) => ({ slug: x.interest.slug, label: x.interest.label })),
      hotspots: hotspots
        .filter((x) => x.userId === id)
        .map((x) => ({ id: x.hotspot.id, name: x.hotspot.name })),
      lifestyle: lifestyle
        .filter((l) => l.userId === id)
        .filter((l) => l.visibility === "PUBLIC" || opts.connected?.has(id))
        .filter((l) => allowCannabis || l.category !== "CANNABIS")
        .map((l) => {
          const def = LIFESTYLE_OPTIONS[l.category as LifestyleKey];
          return {
            category: l.category as LifestyleKey,
            label: def.label,
            value: def.options.find((o) => o.value === l.value)?.label ?? "",
          };
        })
        .filter((l) => l.value && l.value !== "Prefer not to say"),
      isDemo: p.isDemo,
    });
  }
  return cards;
}

/** Minimal identity used in lists (chats, requests): name + first photo only. */
export async function miniProfiles(userIds: string[]) {
  if (userIds.length === 0)
    return new Map<string, { userId: string; displayName: string; photoUrl: string | null }>();
  const [profiles, photos] = await Promise.all([
    db.profile.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, displayName: true, status: true },
    }),
    db.photo.findMany({
      where: { ownerId: { in: userIds }, status: "APPROVED" },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  const s = storage();
  const out = new Map<string, { userId: string; displayName: string; photoUrl: string | null }>();
  for (const p of profiles) {
    const ph = photos.find((x) => x.ownerId === p.userId);
    const gone = p.status === "DELETED";
    out.set(p.userId, {
      userId: p.userId,
      displayName: gone ? "Former member" : p.displayName,
      photoUrl: !gone && ph ? await s.readUrl(ph.objectKey, READ_URL_TTL) : null,
    });
  }
  return out;
}
