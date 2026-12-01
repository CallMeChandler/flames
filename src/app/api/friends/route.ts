import { route } from "@/lib/http/handler";
import { requireMember } from "@/lib/authorization/actor";
import { listFriends } from "@/lib/services/circle";

export const GET = route(async () => {
  const { userId } = await requireMember();
  return { items: await listFriends(userId) };
});
