import "server-only";
import { db } from "@/lib/db";
import { blockedIds } from "@/lib/authorization/blocks";
import { ageOn } from "@/lib/eligibility/rules";
import {
  mutualPreferences,
  passesDealbreakers,
  type Dealbreaker,
  type MatchFeatures,
} from "@/lib/matching/score";
import { cannabisEnabled } from "./onboarding";
import { env } from "@/lib/env";
import type { Prisma } from "@/generated/prisma/client";
import { PREFER_NOT, type LifestyleKey } from "@/lib/validation/domain";
import type { Mode } from "@/generated/prisma/enums";

export type DiscoveryMode = Extract<Mode, "SPARK" | "CIRCLE">;

function adultCutoff(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
}

/** Matching features. Lifestyle includes only values shared for matching (never PRIVATE). */
export async function loadFeatures(
  userIds: string[],
  mode: DiscoveryMode,
): Promise<Map<string, MatchFeatures>> {
  if (userIds.length === 0) return new Map();
  const [profiles, interests, hotspots, prompts, lifestyle, prefs] = await Promise.all([
    db.profile.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, dob: true, gender: true, lastActiveDay: true },
    }),
    db.userInterest.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, interest: { select: { slug: true } } },
    }),
    db.profileHotspot.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, hotspotId: true },
    }),
    db.promptAnswer.findMany({
      where: { userId: { in: userIds }, moderation: "APPROVED" },
      select: { userId: true, promptId: true, answer: true },
    }),
    db.lifestylePreference.findMany({
      where: {
        userId: { in: userIds },
        matchingConsent: true,
        visibility: { not: "PRIVATE" },
        value: { not: null },
      },
      select: { userId: true, category: true, value: true },
    }),
    db.modePreference.findMany({ where: { userId: { in: userIds }, mode } }),
  ]);
  const now = new Date();
  const allowCannabis = cannabisEnabled();
  const map = new Map<string, MatchFeatures>();
  for (const p of profiles) {
    const pref = prefs.find((x) => x.userId === p.userId);
    map.set(p.userId, {
      userId: p.userId,
      age: ageOn(p.dob, now),
      gender: p.gender,
      interests: new Set(),
      hotspots: new Set(),
      prompts: new Map(),
      lifestyle: new Map(),
      intention: mode === "SPARK" ? (pref?.intention ?? null) : null,
      lastActiveDay: p.lastActiveDay,
      pref: {
        seekingGenders: pref?.seekingGenders ?? [],
        ageMin: pref?.ageMin ?? 18,
        ageMax: pref?.ageMax ?? 99,
        dealbreakers: ((pref?.dealbreakers as Dealbreaker[] | null) ?? []).filter(
          (d) => allowCannabis || d.category !== "CANNABIS",
        ),
        dealbreakerUnknown: pref?.dealbreakerUnknown ?? "INCLUDE",
      },
    });
  }
  for (const i of interests) map.get(i.userId)?.interests.add(i.interest.slug);
  for (const h of hotspots) map.get(h.userId)?.hotspots.add(h.hotspotId);
  for (const a of prompts) map.get(a.userId)?.prompts.set(a.promptId, a.answer);
  for (const l of lifestyle) {
    if (!l.value || l.value === PREFER_NOT) continue;
    if (l.category === "CANNABIS" && !allowCannabis) continue;
    map.get(l.userId)?.lifestyle.set(l.category as LifestyleKey, l.value);
  }
  return map;
}

/**
 * Demo profiles (synthetic fixtures and staff test personas) never mix with real members outside
 * DEMO_MODE. A real member sees them only if they are staff and STAFF_TEST_PERSONAS is on; a demo
 * profile sees only staff accounts. Everyone else is limited to real profiles.
 */
export async function demoScope(viewerId: string): Promise<Prisma.ProfileWhereInput> {
  const e = env();
  if (e.DEMO_MODE) return {};
  const [viewer, staff] = await Promise.all([
    db.profile.findUnique({ where: { userId: viewerId }, select: { isDemo: true } }),
    db.staffRole.findUnique({ where: { userId: viewerId }, select: { role: true } }),
  ]);
  if (viewer?.isDemo)
    return e.STAFF_TEST_PERSONAS
      ? { isDemo: false, user: { staffRole: { isNot: null } } }
      : { userId: { in: [] } };
  if (staff && e.STAFF_TEST_PERSONAS) return {};
  return { isDemo: false };
}

/**
 * The single source of truth for "may `viewerId` see these people in `mode`". Applies every hard
 * filter: active + onboarded + adult + age/campus approved + photo verified + mode enabled and not
 * paused + not self + no block either way + mutual preferences + dealbreakers both ways +
 * incognito + demo scope. With `ignoreInteractions=false` it also removes people already passed/liked/matched.
 */
export async function visibleUserIds(
  viewerId: string,
  mode: DiscoveryMode,
  opts: { only?: string[]; ignoreInteractions?: boolean } = {},
): Promise<string[]> {
  const blocked = await blockedIds(viewerId);
  const idFilter = opts.only
    ? { in: opts.only.filter((id) => id !== viewerId && !blocked.has(id)) }
    : { notIn: [viewerId, ...blocked] };
  const scope = await demoScope(viewerId);
  const rows = await db.profile.findMany({
    where: {
      AND: [scope],
      userId: idFilter,
      status: "ACTIVE",
      onboardingCompletedAt: { not: null },
      dob: { lte: adultCutoff() },
      user: {
        eligibility: {
          is: { ageStatus: "APPROVED", campusStatus: "APPROVED", photoStatus: "PASSED" },
        },
        modePreferences: { some: { mode, enabled: true, paused: false } },
      },
    },
    select: { userId: true },
  });
  let ids = rows.map((r) => r.userId);
  if (ids.length === 0) return [];

  if (!opts.ignoreInteractions) {
    const exclude = new Set<string>();
    const passes = await db.pass.findMany({
      where: {
        actorId: viewerId,
        mode,
        targetId: { in: ids },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { targetId: true },
    });
    passes.forEach((p) => exclude.add(p.targetId));
    if (mode === "SPARK") {
      const likes = await db.like.findMany({
        where: { senderId: viewerId, recipientId: { in: ids }, status: { not: "WITHDRAWN" } },
        select: { recipientId: true },
      });
      likes.forEach((l) => exclude.add(l.recipientId));
      const matches = await db.match.findMany({
        where: {
          mode: "SPARK",
          OR: [
            { userLowId: viewerId, userHighId: { in: ids } },
            { userHighId: viewerId, userLowId: { in: ids } },
          ],
        },
        select: { userLowId: true, userHighId: true },
      });
      matches.forEach((m) => exclude.add(m.userLowId === viewerId ? m.userHighId : m.userLowId));
    } else {
      const reqs = await db.friendRequest.findMany({
        where: {
          senderId: viewerId,
          recipientId: { in: ids },
          status: { in: ["PENDING", "DECLINED", "ACCEPTED"] },
        },
        select: { recipientId: true },
      });
      reqs.forEach((r) => exclude.add(r.recipientId));
      const fr = await db.friendship.findMany({
        where: {
          OR: [
            { userLowId: viewerId, userHighId: { in: ids } },
            { userHighId: viewerId, userLowId: { in: ids } },
          ],
        },
        select: { userLowId: true, userHighId: true },
      });
      fr.forEach((f) => exclude.add(f.userLowId === viewerId ? f.userHighId : f.userLowId));
    }
    ids = ids.filter((id) => !exclude.has(id));
  }
  if (ids.length === 0) return [];

  // Incognito: visible only to people they have explicitly reached out to in this mode.
  const incognito = await db.modePreference.findMany({
    where: { userId: { in: ids }, mode, visibility: "INCOGNITO" },
    select: { userId: true },
  });
  if (incognito.length) {
    const incIds = incognito.map((i) => i.userId);
    const reachedOut = new Set(
      mode === "SPARK"
        ? (
            await db.like.findMany({
              where: {
                senderId: { in: incIds },
                recipientId: viewerId,
                status: { in: ["PENDING", "ACCEPTED"] },
              },
              select: { senderId: true },
            })
          ).map((l) => l.senderId)
        : (
            await db.friendRequest.findMany({
              where: {
                senderId: { in: incIds },
                recipientId: viewerId,
                status: { in: ["PENDING", "ACCEPTED"] },
              },
              select: { senderId: true },
            })
          ).map((r) => r.senderId),
    );
    const hidden = new Set(incIds.filter((id) => !reachedOut.has(id)));
    ids = ids.filter((id) => !hidden.has(id));
  }
  if (ids.length === 0) return [];

  const features = await loadFeatures([viewerId, ...ids], mode);
  const me = features.get(viewerId);
  if (!me) return [];
  return ids.filter((id) => {
    const them = features.get(id);
    return (
      !!them &&
      mutualPreferences(me, them, mode) &&
      passesDealbreakers(me, them) &&
      passesDealbreakers(them, me)
    );
  });
}

export async function canSee(
  viewerId: string,
  targetId: string,
  mode: DiscoveryMode,
  ignoreInteractions = true,
) {
  const ids = await visibleUserIds(viewerId, mode, { only: [targetId], ignoreInteractions });
  return ids.includes(targetId);
}
