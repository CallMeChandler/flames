import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { cancelDoubleDate, respondToDoubleDate } from "@/lib/services/double-dates";

export const POST = route<{ id: string; action: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  if (params.action === "respond")
    return (await respondToDoubleDate(userId, params.id, await req.json())) ?? { ok: true };
  if (params.action === "cancel") {
    await cancelDoubleDate(userId, params.id);
    return { ok: true };
  }
  throw new AppError("NOT_FOUND", "Unknown action");
});
