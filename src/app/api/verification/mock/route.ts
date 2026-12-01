import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { simulateMockLiveness } from "@/lib/services/verification";

/** DEMO/TEST ONLY — refuses unless VERIFICATION_PROVIDER=mock outside production. */
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  const input = await body(
    req,
    z.object({ verificationId: z.string(), outcome: z.enum(["pass", "fail"]) }),
  );
  await simulateMockLiveness(userId, input.verificationId, input.outcome);
  return { ok: true };
});
