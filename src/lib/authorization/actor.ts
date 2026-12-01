import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth/auth";
import { db } from "@/lib/db";
import { launchGateOpen } from "@/lib/env";
import { AppError } from "@/lib/http/errors";
import { ACCESS_MESSAGES, communityAccess, type AccessDecision } from "@/lib/eligibility/rules";
import type { Mode, StaffRoleKind } from "@/generated/prisma/enums";

/** Session identity from the server-side cookie. The client never supplies its own user id. */
export const getSessionUser = cache(async () => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  return { userId: session.user.id, email: session.user.email };
});

export async function requireUser() {
  const u = await getSessionUser();
  if (!u) throw new AppError("UNAUTHENTICATED", "Please sign in.");
  return u;
}

export async function loadActorState(userId: string) {
  const [profile, eligibility, staff, modes] = await Promise.all([
    db.profile.findUnique({ where: { userId } }),
    db.eligibility.findUnique({ where: { userId } }),
    db.staffRole.findUnique({ where: { userId } }),
    db.modePreference.findMany({ where: { userId } }),
  ]);
  let access: AccessDecision = { ok: false, reason: "ONBOARDING_INCOMPLETE" };
  if (profile) {
    access = communityAccess({
      profileStatus: profile.status,
      onboardingCompleted: !!profile.onboardingCompletedAt,
      ageStatus: eligibility?.ageStatus ?? "NOT_STARTED",
      campusStatus: eligibility?.campusStatus ?? "NOT_STARTED",
      photoStatus: eligibility?.photoStatus ?? "NOT_STARTED",
      dob: profile.dob,
      launchGateOpen: launchGateOpen(),
    });
  }
  return { userId, profile, eligibility, staffRole: staff?.role ?? null, modes, access };
}
export type ActorState = Awaited<ReturnType<typeof loadActorState>>;

/** Requires a signed-in member who passes every community eligibility check. */
export async function requireMember(opts: { mode?: Mode } = {}) {
  const { userId } = await requireUser();
  return assertMember(userId, opts);
}

export async function assertMember(userId: string, opts: { mode?: Mode } = {}) {
  const state = await loadActorState(userId);
  if (!state.access.ok)
    throw new AppError("INELIGIBLE", ACCESS_MESSAGES[state.access.reason], {
      reason: state.access.reason,
    });
  if (opts.mode) {
    const m = state.modes.find((x) => x.mode === opts.mode);
    if (!m?.enabled)
      throw new AppError("FORBIDDEN", "Turn on this mode in your profile to use it.");
    if (m.paused) throw new AppError("FORBIDDEN", "This mode is paused. Resume it in Settings.");
  }
  return state;
}

const RANK: Record<StaffRoleKind, number> = { MODERATOR: 1, ADMIN: 2 };
export async function requireStaff(min: StaffRoleKind = "MODERATOR") {
  const { userId } = await requireUser();
  return assertStaff(userId, min);
}

/** Roles live in their own table with no user-writable API; they can't be self-assigned. */
export async function assertStaff(userId: string, min: StaffRoleKind = "MODERATOR") {
  const staff = await db.staffRole.findUnique({ where: { userId } });
  if (!staff || RANK[staff.role] < RANK[min])
    throw new AppError("FORBIDDEN", "Staff access required.");
  return { userId, role: staff.role };
}
