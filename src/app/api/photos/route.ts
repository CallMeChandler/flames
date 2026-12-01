import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { listOwnPhotos, reorderPhotos } from "@/lib/services/photos";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listOwnPhotos(userId) };
});
export const PUT = route(async (req) => {
  const { userId } = await requireUser();
  await reorderPhotos(userId, await req.json());
  return { ok: true };
});
