import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { pass } from "@/lib/services/spark";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  await pass(userId, await req.json());
  return { ok: true };
});
