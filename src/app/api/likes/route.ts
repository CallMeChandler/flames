import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { incomingLikes, sendLike } from "@/lib/services/spark";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await incomingLikes(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return sendLike(userId, await req.json());
});
