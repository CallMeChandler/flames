import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { blockUser, listBlocked } from "@/lib/services/safety";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listBlocked(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  await blockUser(userId, await req.json());
  return { ok: true };
});
