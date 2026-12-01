import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createCircle, listCircles } from "@/lib/services/circle";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listCircles(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createCircle(userId, await req.json());
});
