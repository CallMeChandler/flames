import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { conversationDetail } from "@/lib/services/chat";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  return conversationDetail(userId, params.id);
});
