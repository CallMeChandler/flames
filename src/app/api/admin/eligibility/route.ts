import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { eligibilityQueue, staffDecideEligibility } from "@/lib/services/admin";
import { AppError } from "@/lib/http/errors";

export const GET = route(async () => {
  const { userId } = await requireStaff();
  return { items: await eligibilityQueue(userId) };
});
/** Manual eligibility decisions are ADMIN-only and fully audited. */
export const POST = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  const b = await body(
    req,
    z.object({
      userId: z.string(),
      field: z.enum(["age", "campus"]),
      decision: z.enum(["APPROVED", "DENIED"]),
      reasonCode: z.string().min(2).max(40),
    }),
  );
  if (b.userId === userId) throw new AppError("FORBIDDEN", "You can't decide your own eligibility");
  await staffDecideEligibility(userId, b.userId, b.field, b.decision, b.reasonCode);
  return { ok: true };
});
