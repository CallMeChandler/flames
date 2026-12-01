import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { addCrush, listCrushes } from "@/lib/services/spark";

/** GET returns only the caller's own outbound crushes. There is no endpoint for incoming crushes. */
export const GET = route(async () => {
  const { userId } = await requireUser();
  return listCrushes(userId);
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return addCrush(userId, await req.json());
});
