import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { listConversations } from "@/lib/services/chat";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listConversations(userId) };
});
