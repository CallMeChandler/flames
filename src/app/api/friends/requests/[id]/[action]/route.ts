import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { cancelFriendRequest, respondFriendRequest } from "@/lib/services/circle";

export const POST = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  if (params.action === "accept" || params.action === "decline")
    return respondFriendRequest(userId, params.id, params.action);
  if (params.action === "cancel") {
    await cancelFriendRequest(userId, params.id);
    return { ok: true };
  }
  throw new AppError("NOT_FOUND", "Unknown action");
});
