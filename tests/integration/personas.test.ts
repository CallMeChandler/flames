import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { resetEnvCache } from "@/lib/env";
import { discover, incomingLikes, respondToLike, sendLike } from "@/lib/services/spark";
import { listPersonas, personaAct, personaThread } from "@/lib/services/personas";
import { listMessages, sendMessage } from "@/lib/services/chat";
import { member, resetDb } from "./helpers";

const saved = { DEMO_MODE: process.env.DEMO_MODE, PERSONAS: process.env.STAFF_TEST_PERSONAS };

function setEnv(demo: boolean, personas: boolean) {
  process.env.DEMO_MODE = String(demo);
  process.env.STAFF_TEST_PERSONAS = String(personas);
  resetEnvCache();
}

beforeEach(async () => {
  await resetDb();
  setEnv(false, true);
});
afterEach(() => {
  process.env.DEMO_MODE = saved.DEMO_MODE;
  process.env.STAFF_TEST_PERSONAS = saved.PERSONAS;
  resetEnvCache();
});

/** member() makes demo fixtures; these are "real" accounts. */
async function real(staff?: "ADMIN" | "MODERATOR") {
  const m = await member();
  await db.profile.update({ where: { userId: m.id }, data: { isDemo: false } });
  if (staff) await db.staffRole.create({ data: { userId: m.id, role: staff } });
  return m;
}
const ids = async (viewer: string) => (await discover(viewer, "SPARK")).items.map((p) => p.userId);

describe("Staff test personas", () => {
  it("are visible only to staff, and only see staff, outside demo mode", async () => {
    const admin = await real("ADMIN");
    const student = await real();
    const persona = await member(); // isDemo
    expect(await ids(admin.id)).toEqual(expect.arrayContaining([persona.id, student.id]));
    expect(await ids(student.id)).not.toContain(persona.id);
    expect(await ids(student.id)).toContain(admin.id);
    const seenByPersona = await ids(persona.id);
    expect(seenByPersona).toContain(admin.id);
    expect(seenByPersona).not.toContain(student.id);
    // A persona can't reach a real member directly either.
    await expect(
      sendLike(persona.id, { recipientId: student.id, targetPhotoId: student.photoId }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("disappear for everyone, staff included, when the switch is off", async () => {
    setEnv(false, false);
    const admin = await real("ADMIN");
    const persona = await member();
    expect(await ids(admin.id)).not.toContain(persona.id);
    expect(await ids(persona.id)).toEqual([]);
    await expect(listPersonas(admin.id, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lets an admin like, match and chat as a persona with their own account", async () => {
    const admin = await real("ADMIN");
    const persona = await member({ name: "Persona" });
    await personaAct(admin.id, {
      action: "like",
      personaId: persona.id,
      targetId: admin.id,
      comment: "Hi from a test persona",
    });
    const inbox = await incomingLikes(admin.id);
    expect(inbox.map((l) => l.profile.userId)).toEqual([persona.id]);
    await respondToLike(admin.id, inbox[0]!.id, "accept");

    const list = await listPersonas(admin.id, admin.id);
    const row = list.find((p) => p.userId === persona.id)!;
    expect(row.conversation?.kind).toBe("match");

    await personaAct(admin.id, {
      action: "message",
      personaId: persona.id,
      targetId: admin.id,
      body: "Coffee at the library lawn?",
      clientMessageId: "persona-msg-0001",
    });
    const mine = await listMessages(admin.id, row.conversation!.id);
    expect(mine.items.map((m) => m.body)).toContain("Coffee at the library lawn?");
    await sendMessage(admin.id, row.conversation!.id, {
      body: "Sure!",
      clientMessageId: "admin-msg-00001",
    });
    const thread = await personaThread(admin.id, persona.id, admin.id);
    expect(thread.messages.map((m) => m.body)).toEqual(["Coffee at the library lawn?", "Sure!"]);

    const logged = await db.auditLog.findMany({ where: { actorId: admin.id } });
    expect(logged.map((l) => l.action)).toEqual(
      expect.arrayContaining(["persona.like", "persona.message"]),
    );
    // Message text never lands in the audit log.
    expect(JSON.stringify(logged)).not.toContain("Coffee");
  });

  it("accepts a like the admin sent to a persona", async () => {
    const admin = await real("ADMIN");
    const persona = await member();
    await sendLike(admin.id, { recipientId: persona.id, targetPhotoId: persona.photoId });
    await personaAct(admin.id, {
      action: "accept_like",
      personaId: persona.id,
      targetId: admin.id,
    });
    expect(await db.match.count()).toBe(1);
  });

  it("refuses real members as targets, non-demo profiles as personas, and moderators", async () => {
    const admin = await real("ADMIN");
    const mod = await real("MODERATOR");
    const student = await real();
    const persona = await member();
    await expect(
      personaAct(admin.id, { action: "like", personaId: persona.id, targetId: student.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      personaAct(admin.id, { action: "like", personaId: student.id, targetId: admin.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      personaAct(mod.id, { action: "like", personaId: persona.id, targetId: mod.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      personaAct(admin.id, {
        action: "message",
        personaId: persona.id,
        targetId: admin.id,
        body: "hello",
        clientMessageId: "persona-msg-0002",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.like.count()).toBe(0);
  });
});
