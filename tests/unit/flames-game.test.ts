import { describe, expect, it } from "vitest";
import { FLAMES, FLAMES_VERDICT, flames, flamesTrace } from "@/lib/flames-game";

describe("flamesTrace", () => {
  it("points at the letters that cross each other out", () => {
    const a = "Ira";
    const b = "Kabir";
    const t = flamesTrace(a, b);
    expect(t.pairs).toHaveLength(3);
    for (const p of t.pairs) expect(a[p.a]!.toLowerCase()).toBe(b[p.b]!.toLowerCase());
    expect(t.remaining).toBe(2);
  });

  it("never uses a letter twice and agrees with the plain game", () => {
    for (const [a, b] of [
      ["Anna", "Nan"],
      ["Mary Ann", "Ayaan"],
      ["Zoë", "Oz"],
      ["", "Dev"],
    ] as const) {
      const t = flamesTrace(a, b);
      expect(new Set(t.pairs.map((p) => p.a)).size).toBe(t.pairs.length);
      expect(new Set(t.pairs.map((p) => p.b)).size).toBe(t.pairs.length);
      const letters = (s: string) => s.replace(/[^a-z]/gi, "").length;
      expect(t.remaining).toBe(letters(a) + letters(b) - 2 * t.pairs.length);
      expect(t.result).toBe(flames(a, b).result);
    }
  });

  it("strikes off five letters, leaving a result with something to say", () => {
    const t = flamesTrace("Ira", "Kabir");
    expect(t.eliminated).toHaveLength(FLAMES.length - 1);
    expect(t.eliminated).not.toContain(t.result);
    expect(FLAMES_VERDICT[t.result]).toBeTruthy();
  });

  it("is a tie when every letter is crossed out", () => {
    expect(flamesTrace("Dev", "dev")).toMatchObject({ remaining: 0, eliminated: [] });
  });
});
