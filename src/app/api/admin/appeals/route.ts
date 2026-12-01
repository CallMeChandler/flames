import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { appealsQueue, decideAppeal } from "@/lib/services/admin";

export const GET = route(async () => {
  const { userId } = await requireStaff();
  return { items: await appealsQueue(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  const b = await body(
    req,
    z.object({ appealId: z.string(), outcome: z.enum(["UPHELD", "OVERTURNED"]) }),
  );
  await decideAppeal(userId, b.appealId, b.outcome);
  return { ok: true };
});
