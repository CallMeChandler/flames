import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { discover, sendLike } from "@/lib/services/spark";
import { blockUser } from "@/lib/services/safety";
import { member, resetDb } from "./helpers";

beforeEach(resetDb);

const ids = async (viewer: string, mode: "SPARK" | "CIRCLE" = "SPARK") =>
  (await discover(viewer, mode, null, 20)).items.map((c) => c.userId);

describe("Discovery hard filters", () => {
  it("excludes hidden, blocked, ineligible, unverified, paused, suspended, underage and disabled-mode users", async () => {
    const viewer = await member();
    const ok = await member();
    const unverified = await member({ photo: "PENDING" });
    const failed = await member({ photo: "FAILED" });
    const agePending = await member({ age: "PENDING" });
    const paused = await member({ status: "PAUSED" });
    const suspended = await member({ status: "SUSPENDED" });
    const draft = await member({ status: "DRAFT" });
    const minor = await member({ dob: new Date(Date.now() - 17 * 365 * 86400_000) });
    const noSpark = await member({ modes: ["CIRCLE"] });
    const blocker = await member();
    await blockUser(blocker.id, { targetId: viewer.id });
    const seen = await ids(viewer.id);
    expect(seen).toContain(ok.id);
    for (const x of [
      unverified,
      failed,
      agePending,
      paused,
      suspended,
      draft,
      minor,
      noSpark,
      blocker,
    ])
      expect(seen).not.toContain(x.id);
    expect(seen).not.toContain(viewer.id);
  });

  it("users who disable dating never appear in Spark, but can appear in Circle", async () => {
    const viewer = await member();
    const friendOnly = await member({ modes: ["CIRCLE"] });
    expect(await ids(viewer.id, "SPARK")).not.toContain(friendOnly.id);
    expect(await ids(viewer.id, "CIRCLE")).toContain(friendOnly.id);
  });

  it("requires mutual gender and age preferences in Spark", async () => {
    const viewer = await member({ gender: "WOMAN", seeking: ["MAN"] });
    const fits = await member({ gender: "MAN", seeking: ["WOMAN"] });
    const notSeekingViewer = await member({ gender: "MAN", seeking: ["MAN"] });
    const wrongGender = await member({ gender: "WOMAN", seeking: ["WOMAN"] });
    const tooOldForThem = await member({ gender: "MAN", seeking: ["WOMAN"], ageMax: 19 });
    const seen = await ids(viewer.id);
    expect(seen).toContain(fits.id);
    for (const x of [notSeekingViewer, wrongGender, tooOldForThem])
      expect(seen).not.toContain(x.id);
  });

  it("incognito profiles are visible only to people they liked", async () => {
    const viewer = await member();
    const other = await member();
    const ghost = await member({ incognito: ["SPARK"] });
    expect(await ids(viewer.id)).not.toContain(ghost.id);
    await sendLike(ghost.id, { recipientId: viewer.id, targetPhotoId: viewer.photoId });
    expect(await ids(viewer.id)).toContain(ghost.id);
    expect(await ids(other.id)).not.toContain(ghost.id);
  });

  it("never leaks PRIVATE or MATCH_ONLY lifestyle, DOB, email or eligibility in discovery payloads", async () => {
    const viewer = await member();
    const t = await member();
    await db.lifestylePreference.createMany({
      data: [
        { userId: t.id, category: "SMOKING", value: "frequently", visibility: "PRIVATE" },
        {
          userId: t.id,
          category: "DRINKING",
          value: "socially",
          visibility: "MATCH_ONLY",
          matchingConsent: true,
        },
        { userId: t.id, category: "FITNESS", value: "regularly", visibility: "PUBLIC" },
      ],
    });
    const res = await discover(viewer.id, "SPARK", null, 20);
    const card = res.items.find((c) => c.userId === t.id)!;
    const json = JSON.stringify(res);
    expect(json).not.toContain("frequently");
    expect(json).not.toMatch(/Socially/);
    expect(card.lifestyle.map((l) => l.category)).toEqual(["FITNESS"]);
    for (const k of ["dob", "email", "gender", "ageStatus", "campusStatus"])
      expect(Object.keys(card)).not.toContain(k);
  });

  it("dealbreakers ignore private values (unknown) and respect the explicit unknown setting", async () => {
    const viewer = await member();
    const privateSmoker = await member();
    const sharedSmoker = await member();
    const unknown = await member();
    await db.lifestylePreference.create({
      data: {
        userId: privateSmoker.id,
        category: "SMOKING",
        value: "frequently",
        visibility: "PRIVATE",
      },
    });
    await db.lifestylePreference.create({
      data: {
        userId: sharedSmoker.id,
        category: "SMOKING",
        value: "frequently",
        visibility: "PUBLIC",
        matchingConsent: true,
      },
    });
    await db.modePreference.update({
      where: { userId_mode: { userId: viewer.id, mode: "SPARK" } },
      data: { dealbreakers: [{ category: "SMOKING", exclude: ["frequently"] }] },
    });
    let seen = await ids(viewer.id);
    expect(seen).not.toContain(sharedSmoker.id);
    expect(seen).toContain(privateSmoker.id); // private = unknown, never inferred
    expect(seen).toContain(unknown.id);
    await db.modePreference.update({
      where: { userId_mode: { userId: viewer.id, mode: "SPARK" } },
      data: { dealbreakerUnknown: "EXCLUDE" },
    });
    seen = await ids(viewer.id);
    expect(seen).not.toContain(privateSmoker.id);
    expect(seen).not.toContain(unknown.id);
  });

  it("paginates with a stable cursor and no duplicates", async () => {
    const viewer = await member();
    const all = await Promise.all(Array.from({ length: 13 }, () => member()));
    const collected: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof discover>> = await discover(
        viewer.id,
        "SPARK",
        cursor,
        5,
      );
      collected.push(...page.items.map((i) => i.userId));
      cursor = page.nextCursor;
    } while (cursor);
    expect(new Set(collected).size).toBe(collected.length);
    expect(new Set(collected)).toEqual(new Set(all.map((a) => a.id)));
  });

  it("ineligible viewers can't access discovery at all", async () => {
    const v = await member({ photo: "PENDING" });
    await expect(discover(v.id, "SPARK")).rejects.toMatchObject({ code: "INELIGIBLE" });
    const noSpark = await member({ modes: ["CIRCLE"] });
    await expect(discover(noSpark.id, "SPARK")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
