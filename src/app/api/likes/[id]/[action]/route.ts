import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { respondToLike } from "@/lib/services/spark";

export const POST = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  if (params.action !== "accept" && params.action !== "dismiss")
    throw new AppError("NOT_FOUND", "Unknown action");
  return respondToLike(userId, params.id, params.action);
});
