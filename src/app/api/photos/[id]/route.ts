import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { deletePhoto } from "@/lib/services/photos";

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  await deletePhoto(userId, params.id);
  return { ok: true };
});
