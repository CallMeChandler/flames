import "server-only";
import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { assertStaff } from "@/lib/authorization/actor";
import { BAN_REASONS } from "@/lib/validation/domain";
import { normaliseEmail } from "@/lib/validation/email";

const reasons = BAN_REASONS.map((r) => r.value) as [string, ...string[]];
const emailInput = z.email("That doesn't look like an email address").max(254);

export const banSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ban_account"),
    userId: z.string().trim().min(1).max(64),
    /** Also ban the address, so they can't simply sign up again. */
    alsoEmail: z.boolean().default(true),
    reasonCode: z.enum(reasons),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("ban_email"),
    email: z.string().trim().pipe(emailInput),
    reasonCode: z.enum(reasons),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({ action: z.literal("lift"), banId: z.string().min(1) }),
]);

/** Accounts whose address reaches the same mailbox as `email`. */
async function accountsFor(client: Tx | typeof db, email: string) {
  const canonical = normaliseEmail(email);
  const at = canonical.lastIndexOf("@");
  const domain = canonical.slice(at + 1);
  // Narrow in SQL by the first letter and domain, then compare canonical forms exactly.
  const rows = await client.user.findMany({
    where: {
      email: { startsWith: canonical.slice(0, 1), mode: "insensitive" },
      OR: (domain === "gmail.com" ? ["gmail.com", "googlemail.com"] : [domain]).map((d) => ({
        email: { endsWith: `@${d}`, mode: "insensitive" as const },
      })),
    },
    select: { id: true, email: true },
  });
  return rows.filter((u) => normaliseEmail(u.email) === canonical);
}

async function refuseStaffOrSelf(tx: Tx, staffId: string, userId: string) {
  if (userId === staffId) throw new AppError("FORBIDDEN", "You can't ban your own account");
  if (await tx.staffRole.findUnique({ where: { userId } }))
    throw new AppError("FORBIDDEN", "This is a staff account. Remove their staff role first.");
}

/** Signs the person out everywhere, hides them, and closes plans that depend on them. */
async function shutOut(tx: Tx, userId: string) {
  const profile = await tx.profile.findUnique({ where: { userId }, select: { status: true } });
  if (profile && profile.status !== "DELETED")
    await tx.profile.update({ where: { userId }, data: { status: "SUSPENDED" } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.pushSubscription.deleteMany({ where: { userId } });
  await tx.hangout.updateMany({
    where: { hostId: userId, status: "OPEN", startsAt: { gt: new Date() } },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  return profile?.status ?? null;
}

async function activeBan(tx: Tx, kind: "ACCOUNT" | "EMAIL", value: string) {
  return tx.ban.findFirst({ where: { kind, value, liftedAt: null } });
}

export async function banAct(staffId: string, raw: unknown) {
  await assertStaff(staffId, "ADMIN");
  const input = banSchema.parse(raw);
  if (input.action === "lift") return liftBan(staffId, input.banId);

  return db.$transaction(async (tx) => {
    const base = {
      reasonCode: input.reasonCode,
      notes: input.notes || null,
      createdById: staffId,
    };
    const created: string[] = [];
    let affected: { id: string; email: string }[];

    if (input.action === "ban_account") {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { id: true, email: true },
      });
      if (!user) throw new AppError("NOT_FOUND", "No account has that ID");
      await refuseStaffOrSelf(tx, staffId, user.id);
      if (await activeBan(tx, "ACCOUNT", user.id))
        throw new AppError("CONFLICT", "That account is already banned");
      const previousStatus = await shutOut(tx, user.id);
      const b = await tx.ban.create({
        data: { ...base, kind: "ACCOUNT", value: user.id, userId: user.id, previousStatus },
      });
      created.push(b.id);
      const email = normaliseEmail(user.email);
      if (input.alsoEmail && !(await activeBan(tx, "EMAIL", email))) {
        const e = await tx.ban.create({
          data: { ...base, kind: "EMAIL", value: email, userId: user.id },
        });
        created.push(e.id);
      }
      affected = [user];
    } else {
      const email = normaliseEmail(input.email);
      if (await activeBan(tx, "EMAIL", email))
        throw new AppError("CONFLICT", "That email address is already banned");
      affected = await accountsFor(tx, email);
      for (const u of affected) await refuseStaffOrSelf(tx, staffId, u.id);
      // Any account behind the address is banned too, each with its own record to lift.
      for (const u of affected) {
        if (await activeBan(tx, "ACCOUNT", u.id)) continue;
        const previousStatus = await shutOut(tx, u.id);
        const b = await tx.ban.create({
          data: { ...base, kind: "ACCOUNT", value: u.id, userId: u.id, previousStatus },
        });
        created.push(b.id);
      }
      const e = await tx.ban.create({
        data: { ...base, kind: "EMAIL", value: email, userId: affected[0]?.id ?? null },
      });
      created.push(e.id);
    }

    for (const u of affected)
      await tx.moderationAction.create({
        data: {
          moderatorId: staffId,
          targetUserId: u.id,
          action: "ban",
          reasonCode: input.reasonCode,
          notes: input.notes || null,
        },
      });
    // The address itself never goes in the audit log, only the ban ids.
    await audit(tx, {
      actorId: staffId,
      action: `ban.${input.action === "ban_account" ? "account" : "email"}`,
      targetType: "user",
      targetId: affected[0]?.id ?? null,
      metadata: { reasonCode: input.reasonCode, banIds: created, accounts: affected.length },
    });
    return { banned: affected.length, banIds: created };
  });
}

/**
 * Lets the person back in. An account ban and the ban on that account's address are two halves of
 * one decision, so both go together: lifting only one would leave a visible profile whose owner
 * still can't sign in.
 */
async function liftBan(staffId: string, banId: string) {
  return db.$transaction(async (tx) => {
    const ban = await tx.ban.findUnique({ where: { id: banId } });
    if (!ban) throw new AppError("NOT_FOUND", "Ban not found");
    if (ban.liftedAt) throw new AppError("CONFLICT", "That ban was already lifted");
    let accountIds: string[];
    let email: string | null;
    if (ban.kind === "EMAIL") {
      email = ban.value;
      accountIds = (await accountsFor(tx, email)).map((u) => u.id);
    } else {
      accountIds = [ban.value];
      const user = await tx.user.findUnique({
        where: { id: ban.value },
        select: { email: true },
      });
      email = user ? normaliseEmail(user.email) : null;
    }
    const related = await tx.ban.findMany({
      where: {
        liftedAt: null,
        OR: [
          { id: ban.id },
          { kind: "ACCOUNT", value: { in: accountIds } },
          ...(email ? [{ kind: "EMAIL" as const, value: email }] : []),
          { kind: "EMAIL", userId: { in: accountIds } },
        ],
      },
    });
    await tx.ban.updateMany({
      where: { id: { in: related.map((r) => r.id) } },
      data: { liftedAt: new Date(), liftedById: staffId },
    });
    for (const r of related)
      if (r.kind === "ACCOUNT" && r.previousStatus && r.previousStatus !== "SUSPENDED")
        await tx.profile.updateMany({
          where: { userId: r.value, status: "SUSPENDED" },
          data: { status: r.previousStatus },
        });
    await audit(tx, {
      actorId: staffId,
      action: "ban.lifted",
      targetType: "user",
      targetId: ban.userId,
      metadata: { banIds: related.map((r) => r.id) },
    });
    return { lifted: related.length };
  });
}

/** Refuses to un-suspend someone who is still banned (they'd be visible but unable to sign in). */
export async function assertNotBanned(tx: Tx, userId: string) {
  if (await activeBan(tx, "ACCOUNT", userId))
    throw new AppError("CONFLICT", "This account is banned. Lift the ban first.");
}

export async function listBans(staffId: string, opts: { lifted?: boolean } = {}) {
  await assertStaff(staffId, "ADMIN");
  const rows = await db.ban.findMany({
    where: { liftedAt: opts.lifted ? { not: null } : null },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const people = await db.profile.findMany({
    where: { userId: { in: rows.map((r) => r.userId).filter((x): x is string => !!x) } },
    select: { userId: true, displayName: true },
  });
  const names = new Map(people.map((p) => [p.userId, p.displayName]));
  await audit(db, {
    actorId: staffId,
    action: "admin.view_bans",
    targetType: "ban",
    metadata: { count: rows.length },
  });
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    value: r.value,
    displayName: r.userId ? (names.get(r.userId) ?? null) : null,
    reasonCode: r.reasonCode,
    notes: r.notes,
    createdAt: r.createdAt,
    liftedAt: r.liftedAt,
  }));
}

/** Shows an admin exactly who a ban would hit before they confirm. Exact id or address only. */
export async function lookupForBan(staffId: string, raw: string) {
  await assertStaff(staffId, "ADMIN");
  const value = raw.trim();
  const isEmail = value.includes("@");
  const users = isEmail
    ? emailInput.safeParse(value).success
      ? await accountsFor(db, value)
      : []
    : await db.user.findMany({ where: { id: value }, select: { id: true, email: true } });
  const ids = users.map((u) => u.id);
  const [profiles, staff] = await Promise.all([
    db.profile.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, displayName: true, status: true },
    }),
    db.staffRole.findMany({ where: { userId: { in: ids } }, select: { userId: true } }),
  ]);
  await audit(db, {
    actorId: staffId,
    action: "admin.ban_lookup",
    targetType: "user",
    targetId: ids[0] ?? null,
    metadata: { by: isEmail ? "email" : "id", results: ids.length },
  });
  return {
    kind: isEmail ? ("EMAIL" as const) : ("ACCOUNT" as const),
    accounts: ids.map((id) => {
      const p = profiles.find((x) => x.userId === id);
      return {
        userId: id,
        displayName: p?.displayName ?? null,
        status: p?.status ?? "NO_PROFILE",
        isStaff: staff.some((x) => x.userId === id),
      };
    }),
  };
}
