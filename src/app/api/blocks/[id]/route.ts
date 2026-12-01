import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { unblockUser } from "@/lib/services/safety";

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  await unblockUser(userId, params.id);
  return { ok: true };
});
