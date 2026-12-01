import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { deleteOwnMessage } from "@/lib/services/chat";

export const DELETE = route<{ id: string; messageId: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  await deleteOwnMessage(userId, params.id, params.messageId);
  return { ok: true };
});
