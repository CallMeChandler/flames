import { describe, expect, it } from "vitest";
import { inQuietHours } from "@/lib/notifications/push";
import { isSafeKey, verifyLocalSignature, storage } from "@/lib/storage";
import { GENERIC_COPY } from "@/lib/notifications";

describe("quiet hours", () => {
  it("handles overnight windows in campus time", () => {
    // 23:00 IST = 17:30 UTC
    expect(inQuietHours(22 * 60, 7 * 60, new Date("2026-12-01T17:30:00Z"))).toBe(true);
    expect(inQuietHours(22 * 60, 7 * 60, new Date("2026-12-01T06:30:00Z"))).toBe(false);
    expect(inQuietHours(null, null)).toBe(false);
  });
});

describe("storage signing", () => {
  it("issues expiring signatures bound to op and key", async () => {
    const url = new URL(
      await storage().readUrl("photos/abcdefghijklmnopqrstuv.webp", 60),
      "http://x",
    );
    const p = url.searchParams;
    expect(verifyLocalSignature("get", p.get("key")!, p.get("exp")!, p.get("sig")!)).toBe(true);
    expect(verifyLocalSignature("put", p.get("key")!, p.get("exp")!, p.get("sig")!)).toBe(false);
    expect(
      verifyLocalSignature(
        "get",
        "photos/other0000000000000000.webp",
        p.get("exp")!,
        p.get("sig")!,
      ),
    ).toBe(false);
    expect(verifyLocalSignature("get", p.get("key")!, "1", p.get("sig")!)).toBe(false);
  });
  it("rejects path traversal keys", () => {
    expect(isSafeKey("../../etc/passwd")).toBe(false);
    expect(isSafeKey("photos/../../x")).toBe(false);
  });
});

describe("notification copy", () => {
  it("is generic", () => {
    for (const text of Object.values(GENERIC_COPY))
      expect(text).not.toMatch(/crush|drink|smok|cannabis/i);
  });
});
