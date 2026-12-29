import { describe, expect, it } from "vitest";
import { CAMPUS_SPOTS } from "../../prisma/fixtures/catalog";
import { CAMPUS, CAMPUS_H, CAMPUS_W } from "@/components/hangouts/campus-geometry";

describe("campus spots", () => {
  it("have unique slugs and names, and a pin that is either complete or missing", () => {
    expect(new Set(CAMPUS_SPOTS.map((s) => s.slug)).size).toBe(CAMPUS_SPOTS.length);
    expect(new Set(CAMPUS_SPOTS.map((s) => s.name)).size).toBe(CAMPUS_SPOTS.length);
    for (const s of CAMPUS_SPOTS) {
      expect(s.slug).toMatch(/^[a-z0-9-]{2,40}$/);
      expect(s.mapX === null).toBe(s.mapY === null);
      for (const v of [s.mapX, s.mapY]) if (v !== null) expect(v >= 0 && v <= 1000).toBe(true);
    }
  });

  it("are drawn on a map with roads, buildings and water", () => {
    expect(CAMPUS_H).toBeGreaterThan(CAMPUS_W);
    for (const k of ["roads", "buildings", "water", "green"] as const)
      expect(CAMPUS[k]).toMatch(/^M-?\d+ -?\d+L/);
  });
});
