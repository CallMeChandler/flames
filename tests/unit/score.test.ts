import { describe, expect, it } from "vitest";
import {
  compatibility,
  components,
  decodeCursor,
  encodeCursor,
  mutualPreferences,
  paginate,
  passesDealbreakers,
  rankScore,
  sortRanked,
  stableJitter,
  type MatchFeatures,
} from "@/lib/matching/score";

const f = (over: Partial<MatchFeatures> = {}): MatchFeatures => ({
  userId: over.userId ?? "u",
  age: 21,
  gender: "WOMAN",
  interests: new Set(),
  hotspots: new Set(),
  prompts: new Map(),
  lifestyle: new Map(),
  intention: null,
  lastActiveDay: null,
  pref: {
    seekingGenders: ["MAN", "WOMAN", "NONBINARY"],
    ageMin: 18,
    ageMax: 30,
    dealbreakers: [],
    dealbreakerUnknown: "INCLUDE",
  },
  ...over,
});

describe("scoring", () => {
  it("missing data is excluded, not penalised (weights renormalise)", () => {
    const a = f({ interests: new Set(["chess", "films"]) });
    const b = f({ interests: new Set(["chess", "films"]) });
    expect(Object.keys(components(a, b))).toEqual(["interests"]);
    expect(compatibility(a, b)).toBe(1);
  });
  it("no shared data gives zero, never negative", () => {
    expect(compatibility(f(), f())).toBe(0);
  });
  it("lifestyle similarity is ordinal and ignores prefer-not-to-say", () => {
    const a = f({
      lifestyle: new Map([
        ["DRINKING", "never"],
        ["SLEEP", "prefer_not_to_say"],
      ]),
    });
    const b = f({
      lifestyle: new Map([
        ["DRINKING", "frequently"],
        ["SLEEP", "night_owl"],
      ]),
    });
    expect(components(a, b).lifestyle).toBe(0);
  });
  it("is deterministic and stable", () => {
    expect(stableJitter("a", "b", "d")).toBe(stableJitter("a", "b", "d"));
    expect(rankScore(0.5, 0.5, 0)).toBe(0.5);
    expect(rankScore(0.5, 0.5, 100)).toBeLessThan(0.5);
  });
});

describe("hard preferences", () => {
  it("Spark requires mutual gender fit; Circle without filters is open", () => {
    const w = f({ userId: "w", gender: "WOMAN", pref: { ...f().pref, seekingGenders: ["MAN"] } });
    const m = f({ userId: "m", gender: "MAN", pref: { ...f().pref, seekingGenders: ["MAN"] } });
    expect(mutualPreferences(w, m, "SPARK")).toBe(false);
    expect(
      mutualPreferences(
        { ...w, pref: { ...w.pref, seekingGenders: ["WOMAN"] } },
        { ...m, pref: { ...m.pref, seekingGenders: [] } },
        "CIRCLE",
      ),
    ).toBe(false);
    expect(mutualPreferences(w, { ...m, pref: { ...m.pref, seekingGenders: [] } }, "CIRCLE")).toBe(
      true,
    );
    expect(
      mutualPreferences(
        { ...w, pref: { ...w.pref, seekingGenders: [] } },
        { ...m, pref: { ...m.pref, seekingGenders: [] } },
        "CIRCLE",
      ),
    ).toBe(true);
  });
  it("unknown lifestyle follows explicit dealbreaker setting", () => {
    const seeker = f({
      pref: { ...f().pref, dealbreakers: [{ category: "SMOKING", exclude: ["frequently"] }] },
    });
    expect(passesDealbreakers(seeker, f())).toBe(true);
    expect(
      passesDealbreakers(
        { ...seeker, pref: { ...seeker.pref, dealbreakerUnknown: "EXCLUDE" } },
        f(),
      ),
    ).toBe(false);
    expect(passesDealbreakers(seeker, f({ lifestyle: new Map([["SMOKING", "frequently"]]) }))).toBe(
      false,
    );
    expect(passesDealbreakers(seeker, f({ lifestyle: new Map([["SMOKING", "never"]]) }))).toBe(
      true,
    );
  });
});

describe("cursor pagination", () => {
  it("walks every item once", () => {
    const items = sortRanked(
      Array.from({ length: 23 }, (_, i) => ({
        userId: `u${String(i).padStart(2, "0")}`,
        score: Math.round((i % 5) * 0.1 * 1e6) / 1e6,
      })),
    );
    const seen: string[] = [];
    let cursor = null;
    for (;;) {
      const { page, nextCursor } = paginate(items, cursor, 4);
      seen.push(...page.map((p) => p.userId));
      if (!nextCursor) break;
      cursor = decodeCursor(nextCursor);
    }
    expect(seen).toHaveLength(23);
    expect(new Set(seen).size).toBe(23);
  });
  it("rejects malformed cursors", () => {
    expect(decodeCursor("not-base64-json")).toBeNull();
    expect(decodeCursor(encodeCursor({ s: 1, id: "x" }))).toEqual({ s: 1, id: "x" });
  });
});
