import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { upsertHotspot } from "@/lib/services/admin";

export const POST = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  return upsertHotspot(userId, await req.json());
});
