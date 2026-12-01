import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { removeFriend } from "@/lib/services/circle";

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  await removeFriend(userId, params.id);
  return { ok: true };
});
