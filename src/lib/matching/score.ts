/**
 * Deterministic, explainable compatibility ranking. No ML, no inference of sensitive habits,
 * and no claim of scientific accuracy. Missing or PRIVATE data is excluded, and the remaining
 * weights are renormalised so absence never counts as a negative.
 */
import { LIFESTYLE_ORDINAL, PREFER_NOT, type LifestyleKey } from "@/lib/validation/domain";

export const WEIGHTS = {
  interests: 0.25,
  lifestyle: 0.25,
  prompts: 0.2,
  intentions: 0.15,
  activities: 0.1,
  recency: 0.05,
} as const;
type Component = keyof typeof WEIGHTS;

export type Gender = "WOMAN" | "MAN" | "NONBINARY" | "SELF_DESCRIBED";
export type Dealbreaker = { category: LifestyleKey; exclude: string[] };

export type MatchFeatures = {
  userId: string;
  age: number;
  gender: Gender | null;
  interests: Set<string>;
  hotspots: Set<string>;
  prompts: Map<string, string>; // promptId -> answer text
  /** Only values the person consented to use for matching (non-PRIVATE, matchingConsent). */
  lifestyle: Map<LifestyleKey, string>;
  intention: string | null;
  lastActiveDay: Date | null;
  pref: {
    seekingGenders: Gender[];
    ageMin: number;
    ageMax: number;
    dealbreakers: Dealbreaker[];
    dealbreakerUnknown: "INCLUDE" | "EXCLUDE";
  };
};

/** Mutual hard preferences. Spark requires mutual gender + age fit; Circle applies only filters set. */
export function mutualPreferences(
  a: MatchFeatures,
  b: MatchFeatures,
  mode: "SPARK" | "CIRCLE",
): boolean {
  const fits = (seeker: MatchFeatures, other: MatchFeatures) => {
    if (other.age < seeker.pref.ageMin || other.age > seeker.pref.ageMax) return false;
    if (mode === "SPARK")
      return !!other.gender && seeker.pref.seekingGenders.includes(other.gender);
    return (
      seeker.pref.seekingGenders.length === 0 ||
      (!!other.gender && seeker.pref.seekingGenders.includes(other.gender))
    );
  };
  return fits(a, b) && fits(b, a);
}

/**
 * Dealbreakers apply only to values the other person shared for matching. Unknown values follow
 * the seeker's explicit, disclosed setting (INCLUDE by default).
 */
export function passesDealbreakers(seeker: MatchFeatures, other: MatchFeatures): boolean {
  for (const d of seeker.pref.dealbreakers) {
    const v = other.lifestyle.get(d.category);
    if (v === undefined || v === PREFER_NOT) {
      if (seeker.pref.dealbreakerUnknown === "EXCLUDE") return false;
      continue;
    }
    if (d.exclude.includes(v)) return false;
  }
  return true;
}

function jaccard<T>(a: Set<T>, b: Set<T>): number | null {
  if (a.size === 0 || b.size === 0) return null;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function tokens(s: string) {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3),
  );
}

export function lifestyleSimilarity(
  a: Map<LifestyleKey, string>,
  b: Map<LifestyleKey, string>,
): number | null {
  const scores: number[] = [];
  for (const [cat, va] of a) {
    const vb = b.get(cat);
    if (!vb || va === PREFER_NOT || vb === PREFER_NOT) continue;
    const scale = LIFESTYLE_ORDINAL[cat];
    if (!scale) continue;
    const ia = scale.indexOf(va);
    const ib = scale.indexOf(vb);
    if (ia < 0 || ib < 0) continue;
    scores.push(1 - Math.abs(ia - ib) / Math.max(1, scale.length - 1));
  }
  return scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null;
}

function promptSimilarity(a: Map<string, string>, b: Map<string, string>): number | null {
  if (a.size === 0 || b.size === 0) return null;
  const sharedPrompts = [...a.keys()].filter((k) => b.has(k)).length / Math.min(a.size, b.size);
  const ta = tokens([...a.values()].join(" "));
  const tb = tokens([...b.values()].join(" "));
  const text = jaccard(ta, tb) ?? 0;
  return Math.min(1, 0.5 * sharedPrompts + 0.5 * Math.min(1, text * 3));
}

function recency(d: Date | null, now: Date): number | null {
  if (!d) return null;
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  return Math.max(0, 1 - days / 30);
}

export function components(
  a: MatchFeatures,
  b: MatchFeatures,
  now = new Date(),
): Partial<Record<Component, number>> {
  const out: Partial<Record<Component, number>> = {};
  const i = jaccard(a.interests, b.interests);
  if (i !== null) out.interests = Math.min(1, i * 2);
  const l = lifestyleSimilarity(a.lifestyle, b.lifestyle);
  if (l !== null) out.lifestyle = l;
  const p = promptSimilarity(a.prompts, b.prompts);
  if (p !== null) out.prompts = p;
  if (a.intention && b.intention) out.intentions = a.intention === b.intention ? 1 : 0.4;
  const h = jaccard(a.hotspots, b.hotspots);
  if (h !== null) out.activities = h;
  const r = recency(b.lastActiveDay, now);
  if (r !== null) out.recency = r;
  return out;
}

/** Weighted mean over available components only (weights renormalised). Range 0..1. */
export function compatibility(a: MatchFeatures, b: MatchFeatures, now = new Date()): number {
  const c = components(a, b, now);
  let num = 0;
  let den = 0;
  for (const [k, v] of Object.entries(c) as [Component, number][]) {
    num += WEIGHTS[k] * v;
    den += WEIGHTS[k];
  }
  return den === 0 ? 0 : num / den;
}

/** Stable per-viewer pseudo-random tie breaker in [0,1) (FNV-1a). */
export function stableJitter(viewerId: string, candidateId: string, salt = ""): number {
  let h = 0x811c9dc5;
  for (const ch of `${viewerId}:${candidateId}:${salt}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 0x100000000;
}

/**
 * Final ranking score: compatibility plus a small stable jitter for diversity, dampened for
 * profiles already receiving many pending likes (exposure balancing). Rounded for stable cursors.
 */
export function rankScore(compat: number, jitter: number, pendingIncoming: number): number {
  const exposure = 1 - Math.min(0.15, pendingIncoming * 0.01);
  return Math.round((compat * 0.9 + jitter * 0.1) * exposure * 1e6) / 1e6;
}

export type Cursor = { s: number; id: string };
export function encodeCursor(c: Cursor) {
  return Buffer.from(JSON.stringify(c)).toString("base64url");
}
export function decodeCursor(raw: string | null | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(Buffer.from(raw, "base64url").toString()) as Cursor;
    return typeof c.s === "number" && typeof c.id === "string" ? c : null;
  } catch {
    return null;
  }
}

/** Keyset pagination over (score desc, id asc). */
export function paginate<T extends { score: number; userId: string }>(
  sorted: T[],
  cursor: Cursor | null,
  limit: number,
) {
  const start = cursor
    ? sorted.findIndex((x) => x.score < cursor.s || (x.score === cursor.s && x.userId > cursor.id))
    : 0;
  const page = start < 0 ? [] : sorted.slice(start, start + limit);
  const last = page.at(-1);
  const hasMore = start >= 0 && start + limit < sorted.length;
  return {
    page,
    nextCursor: hasMore && last ? encodeCursor({ s: last.score, id: last.userId }) : null,
  };
}

export function sortRanked<T extends { score: number; userId: string }>(items: T[]) {
  return items.sort((a, b) =>
    b.score !== a.score ? b.score - a.score : a.userId < b.userId ? -1 : 1,
  );
}
