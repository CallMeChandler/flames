import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { friendRequests, sendFriendRequest } from "@/lib/services/circle";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return friendRequests(userId);
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return sendFriendRequest(userId, await req.json());
});
