import { NextResponse } from "next/server";
import { getSessionUser, loadActorState } from "@/lib/authorization/actor";

/** Entry point (also the PWA start_url): routes to sign-in, onboarding, or the app. */
export async function GET(req: Request) {
  const base = new URL(req.url);
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL("/sign-in", base));
  const s = await loadActorState(user.userId);
  if (s.staffRole && !s.profile) return NextResponse.redirect(new URL("/admin", base));
  if (!s.profile?.onboardingCompletedAt) return NextResponse.redirect(new URL("/onboarding", base));
  return NextResponse.redirect(new URL("/discover", base));
}
