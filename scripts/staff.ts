/**
 * Staff role management. This is the ONLY way to create moderators/admins: there is deliberately
 * no web API for it, so a compromised account can't promote itself.
 *
 *   pnpm staff list
 *   pnpm staff grant <email> MODERATOR|ADMIN
 *   pnpm staff revoke <email>
 *   pnpm staff approve <email>       # approve age + campus eligibility (operator's own check)
 *
 * `approve` exists for bootstrapping: staff can't approve their own eligibility in /admin, so the
 * first admin (or anyone the operator has personally checked) is approved here instead. Use it
 * only after you have actually confirmed the person is 18+ and a current student.
 *
 * Run it where you run migrations, with DATABASE_URL (or DIRECT_URL) pointing at the target
 * database. The person must have signed in at least once so their account exists. Every change
 * is written to the audit log with actor "cli". Revoking also signs the person out everywhere.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const ROLES = ["MODERATOR", "ADMIN"] as const;
type Role = (typeof ROLES)[number];

function usage(msg?: string): never {
  if (msg) console.error(`Error: ${msg}\n`);
  console.error(
    "Usage:\n  pnpm staff list\n  pnpm staff grant <email> MODERATOR|ADMIN\n  pnpm staff revoke <email>\n  pnpm staff approve <email>",
  );
  process.exit(1);
}

async function main() {
  const [cmd, email, roleArg] = process.argv.slice(2);
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) usage("DATABASE_URL (or DIRECT_URL) is not set");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    const host = new URL(url).hostname;
    console.info(`Database host: ${host}`);

    if (cmd === "list") {
      const rows = await db.staffRole.findMany({
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: "asc" },
      });
      if (!rows.length) console.info("No staff accounts.");
      for (const r of rows)
        console.info(`${r.role.padEnd(10)} ${r.user.email}  (since ${r.createdAt.toISOString()})`);
      return;
    }

    if (cmd !== "grant" && cmd !== "revoke" && cmd !== "approve") usage();
    if (!email) usage("email is required");
    const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) usage(`no account for ${email}. They need to sign in once first.`);

    if (cmd === "grant") {
      const role = roleArg?.toUpperCase() as Role | undefined;
      if (!role || !ROLES.includes(role)) usage("role must be MODERATOR or ADMIN");
      await db.$transaction(async (tx) => {
        const prev = await tx.staffRole.findUnique({ where: { userId: user.id } });
        await tx.staffRole.upsert({
          where: { userId: user.id },
          create: { userId: user.id, role },
          update: { role },
        });
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "staff.granted",
            targetType: "user",
            targetId: user.id,
            metadata: { via: "cli", role, previous: prev?.role ?? null },
          },
        });
      });
      console.info(`Granted ${role} to ${user.email}.`);
      return;
    }

    if (cmd === "approve") {
      await db.$transaction(async (tx) => {
        const prev = await tx.eligibility.findUnique({ where: { userId: user.id } });
        if (!prev) usage(`${email} hasn't started onboarding yet`);
        await tx.eligibility.update({
          where: { userId: user.id },
          data: {
            ageStatus: "APPROVED",
            ageMethod: "MANUAL_REVIEW",
            campusStatus: "APPROVED",
            campusMethod: "MANUAL_REVIEW",
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "eligibility.approved",
            targetType: "user",
            targetId: user.id,
            metadata: { via: "cli", previous: { age: prev.ageStatus, campus: prev.campusStatus } },
          },
        });
      });
      console.info(`Approved age and campus eligibility for ${user.email}.`);
      return;
    }

    // revoke
    await db.$transaction(async (tx) => {
      const prev = await tx.staffRole.findUnique({ where: { userId: user.id } });
      if (!prev) usage(`${email} is not staff`);
      if (prev.role === "ADMIN") {
        const admins = await tx.staffRole.count({ where: { role: "ADMIN" } });
        if (admins <= 1) usage("refusing to remove the last ADMIN");
      }
      await tx.staffRole.delete({ where: { userId: user.id } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "staff.revoked",
          targetType: "user",
          targetId: user.id,
          metadata: { via: "cli", previous: prev.role },
        },
      });
    });
    console.info(`Revoked staff access for ${email} and signed them out.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
