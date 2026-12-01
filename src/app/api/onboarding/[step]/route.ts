import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import * as ob from "@/lib/services/onboarding";

const handlers: Record<string, (userId: string, body: unknown) => Promise<unknown>> = {
  details: ob.saveDetails,
  modes: ob.saveModes,
  prompts: ob.savePrompts,
  interests: ob.saveInterests,
  lifestyle: ob.saveLifestyle,
  preferences: ob.savePreferences,
  privacy: ob.savePrivacy,
  complete: (u) => ob.completeOnboarding(u),
};

export const POST = route<{ step: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  const h = handlers[params.step];
  if (!h) throw new AppError("NOT_FOUND", "Unknown step");
  const body = params.step === "complete" ? {} : await req.json().catch(() => ({}));
  return (await h(userId, body)) ?? { ok: true };
});
