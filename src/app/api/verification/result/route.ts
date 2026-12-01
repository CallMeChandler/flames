import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { completeVerification } from "@/lib/services/verification";

/** The client only says "I'm done"; the server fetches and decides the outcome itself. */
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  const { verificationId } = await body(req, z.object({ verificationId: z.string().min(1) }));
  return completeVerification(userId, verificationId);
});
