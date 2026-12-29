import { describe, expect, it } from "vitest";
import { normaliseEmail } from "@/lib/validation/email";

describe("normaliseEmail", () => {
  it.each([
    ["  A.Name+tag@Gmail.com ", "aname@gmail.com"],
    ["a.name@googlemail.com", "aname@gmail.com"],
    ["btech10001.23@bitmesra.ac.in", "btech10001.23@bitmesra.ac.in"],
    ["someone+flames@outlook.com", "someone@outlook.com"],
  ])("%s → %s", (raw, out) => expect(normaliseEmail(raw)).toBe(out));
});
