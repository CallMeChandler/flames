import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { removeCrush } from "@/lib/services/spark";

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  await removeCrush(userId, params.id);
  return { ok: true };
});
