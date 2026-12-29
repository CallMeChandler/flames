import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth/auth";
import { loadActorState } from "@/lib/authorization/actor";
import { banAct, listBans, lookupForBan } from "@/lib/services/bans";
import { takeAction } from "@/lib/services/admin";
import { deleteAccount } from "@/lib/services/account";
import { discover, incomingLikes, sendLike } from "@/lib/services/spark";
import { member, resetDb } from "./helpers";

beforeEach(resetDb);

async function staff(role: "ADMIN" | "MODERATOR" = "ADMIN") {
  const m = await member();
  await db.staffRole.create({ data: { userId: m.id, role } });
  return m;
}
const setEmail = (id: string, email: string) => db.user.update({ where: { id }, data: { email } });
const session = (userId: string) =>
  db.session.create({
    data: {
      id: crypto.randomUUID(),
      token: crypto.randomUUID(),
      userId,
      expiresAt: new Date(Date.now() + 86400_000),
    },
  });
const status = async (userId: string) =>
  (await db.profile.findUniqueOrThrow({ where: { userId } })).status;
const visibleTo = async (viewer: string) =>
  (await discover(viewer, "SPARK")).items.map((p) => p.userId);
const ban = (userId: string, extra: object = {}) => ({
  action: "ban_account",
  userId,
  reasonCode: "harassment",
  ...extra,
});

/** Requests a code the way the sign-in screen does; returns the captured mail subject. */
async function requestCode(email: string) {
  await auth().api.sendVerificationOTP({ body: { email, type: "sign-in" } });
  const mail = await db.devEmail.findFirst({
    where: { to: email },
    orderBy: { createdAt: "desc" },
  });
  return mail?.subject ?? "";
}

describe("Bans", () => {
  it("banning an account signs it out, hides it and stops it coming back", async () => {
    const admin = await staff();
    const viewer = await member();
    const bad = await member();
    await setEmail(bad.id, "bad.person@gmail.com");
    await session(bad.id);
    expect(await visibleTo(viewer.id)).toContain(bad.id);

    await banAct(admin.id, ban(bad.id));

    expect(await db.session.count({ where: { userId: bad.id } })).toBe(0);
    expect(await visibleTo(viewer.id)).not.toContain(bad.id);
    expect((await loadActorState(bad.id)).access.ok).toBe(false);
    // No sign-in code for the address, or for another spelling of the same Gmail inbox.
    expect(await requestCode("bad.person@gmail.com")).not.toMatch(/^\d{6}/);
    expect(await requestCode("badperson+new@gmail.com")).not.toMatch(/^\d{6}/);
    expect(await requestCode("someone.else@gmail.com")).toMatch(/^\d{6}/);
  });

  it("refuses a session for a banned account even with a valid code", async () => {
    const admin = await staff();
    const bad = await member();
    await setEmail(bad.id, "late@example.test");
    const otp = (await requestCode("late@example.test")).slice(0, 6);
    await banAct(admin.id, ban(bad.id, { alsoEmail: false }));
    await expect(
      auth().api.signInEmailOTP({ body: { email: "late@example.test", otp } }),
    ).rejects.toThrow();
    expect(await db.session.count({ where: { userId: bad.id } })).toBe(0);
  });

  it("bans an address nobody has used yet, so no account can be created with it", async () => {
    const admin = await staff();
    const email = "never.seen@example.test";
    const otp = (await requestCode(email)).slice(0, 6);
    const r = await banAct(admin.id, { action: "ban_email", email, reasonCode: "spam_scam" });
    expect(r).toMatchObject({ banned: 0 });
    await expect(auth().api.signInEmailOTP({ body: { email, otp } })).rejects.toThrow();
    expect(await db.user.count({ where: { email } })).toBe(0);
  });

  it("banning an address also bans the account behind it, and outlives that account", async () => {
    const admin = await staff();
    const bad = await member();
    await setEmail(bad.id, "x.y@gmail.com");
    expect(
      await banAct(admin.id, {
        action: "ban_email",
        email: "XY+1@gmail.com",
        reasonCode: "ban_evasion",
      }),
    ).toMatchObject({ banned: 1 });
    expect(await status(bad.id)).toBe("SUSPENDED");
    await deleteAccount(bad.id, "DELETE");
    expect(await requestCode("xy@gmail.com")).not.toMatch(/^\d{6}/);
  });

  it("lifting either half lets the person fully back in, with their old status", async () => {
    const admin = await staff();
    const bad = await member({ status: "PAUSED" });
    await setEmail(bad.id, "back@example.test");
    await banAct(admin.id, ban(bad.id));
    const items = await listBans(admin.id);
    expect(items.map((b) => b.kind).sort()).toEqual(["ACCOUNT", "EMAIL"]);
    // Un-suspending around the ban is refused.
    await expect(
      takeAction(admin.id, { action: "unsuspend", targetUserId: bad.id, reasonCode: "mistake" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    await banAct(admin.id, { action: "lift", banId: items.find((b) => b.kind === "EMAIL")!.id });
    expect(await listBans(admin.id)).toEqual([]);
    expect(await listBans(admin.id, { lifted: true })).toHaveLength(2);
    expect(await status(bad.id)).toBe("PAUSED");
    expect(await requestCode("back@example.test")).toMatch(/^\d{6}/);
  });

  it("is admin only, and never hits staff or yourself", async () => {
    const admin = await staff();
    const mod = await staff("MODERATOR");
    const bad = await member();
    await expect(banAct(mod.id, ban(bad.id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listBans(mod.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(lookupForBan(mod.id, bad.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(banAct(admin.id, ban(mod.id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(banAct(admin.id, ban(admin.id))).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(banAct(admin.id, ban("nope"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await banAct(admin.id, ban(bad.id));
    await expect(banAct(admin.id, ban(bad.id))).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.ban.count()).toBe(2);
  });

  it("previews who an address or ID belongs to, and keeps addresses out of the audit log", async () => {
    const admin = await staff();
    const bad = await member({ name: "Preview" });
    await setEmail(bad.id, "pre.view@gmail.com");
    expect(await lookupForBan(admin.id, "preview@gmail.com")).toMatchObject({
      kind: "EMAIL",
      accounts: [{ userId: bad.id, displayName: "Preview" }],
    });
    expect((await lookupForBan(admin.id, bad.id)).accounts).toHaveLength(1);
    expect((await lookupForBan(admin.id, "nobody@example.test")).accounts).toEqual([]);
    await banAct(admin.id, ban(bad.id));
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain("gmail.com");
  });
});

describe("Stickers on likes", () => {
  it("reach the recipient with their position, and only known stickers are accepted", async () => {
    const a = await member();
    const b = await member();
    const like = (sticker: unknown) =>
      sendLike(a.id, { recipientId: b.id, targetPhotoId: b.photoId, sticker });
    await expect(like({ slug: "nope", x: 10, y: 10 })).rejects.toThrow();
    await expect(like({ slug: "chai", x: 140, y: 10 })).rejects.toThrow();
    await like({ slug: "chai", x: 33.4, y: 71.8 });
    const [got] = await incomingLikes(b.id);
    expect(got!.sticker).toEqual({ slug: "chai", x: 33, y: 72 });
    expect(got!.target).toMatchObject({ kind: "photo", photoId: b.photoId });
    expect((got!.target as { url: string }).url).toBeTruthy();
  });
});
