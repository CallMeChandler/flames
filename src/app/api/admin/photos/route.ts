import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { decidePhoto, photoReviewQueue } from "@/lib/services/admin";

export const GET = route(async () => {
  const { userId } = await requireStaff();
  return { items: await photoReviewQueue(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireStaff();
  const b = await body(
    req,
    z.object({
      photoId: z.string(),
      decision: z.enum(["approve", "reject"]),
      reasonCode: z.string().min(2).max(40),
    }),
  );
  await decidePhoto(userId, b.photoId, b.decision, b.reasonCode);
  return { ok: true };
});
