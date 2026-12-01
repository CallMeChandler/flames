import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { getHangout } from "@/lib/services/hangouts";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  return getHangout(userId, params.id);
});
