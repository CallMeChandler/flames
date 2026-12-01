import { describe, expect, it } from "vitest";
import { blockedLabels } from "@/lib/moderation/image";

describe("image moderation policy", () => {
  it("blocks sexual, violent, hate and drug labels in both AWS taxonomies", () => {
    expect(blockedLabels([{ Name: "Explicit Nudity", Confidence: 90 }], 60)).toEqual([
      "Explicit Nudity",
    ]);
    expect(
      blockedLabels(
        [{ Name: "Exposed Male Genitalia", ParentName: "Explicit", Confidence: 90 }],
        60,
      ),
    ).toEqual(["Explicit"]);
    expect(blockedLabels([{ Name: "Graphic Violence", Confidence: 80 }], 60)).toHaveLength(1);
    expect(
      blockedLabels([{ Name: "Nazi Party", ParentName: "Hate Symbols", Confidence: 95 }], 60),
    ).toHaveLength(1);
    expect(
      blockedLabels(
        [{ Name: "Drug Paraphernalia", ParentName: "Drugs & Tobacco", Confidence: 70 }],
        60,
      ),
    ).toHaveLength(1);
  });
  it("allows everyday labels and ignores low-confidence hits", () => {
    expect(
      blockedLabels(
        [
          { Name: "Swimwear or Underwear", Confidence: 99 },
          { Name: "Alcoholic Beverages", ParentName: "Alcohol", Confidence: 99 },
          { Name: "Smoking", ParentName: "Tobacco", Confidence: 90 },
          { Name: "Explicit Nudity", Confidence: 30 },
        ],
        60,
      ),
    ).toEqual([]);
  });
});
