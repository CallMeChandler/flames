import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createQuickHangout } from "@/lib/services/hangouts";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createQuickHangout(userId, await req.json());
});
