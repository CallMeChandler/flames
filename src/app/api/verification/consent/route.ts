import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { grantBiometricConsent } from "@/lib/services/verification";

export const POST = route(async () => {
  const { userId } = await requireUser();
  await grantBiometricConsent(userId);
  return { ok: true };
});
