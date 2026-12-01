import { route } from "@/lib/http/handler";
import { requireMember } from "@/lib/authorization/actor";
import { realtime } from "@/lib/realtime";

/** Minted only for eligible members, scoped to subscribe on their own channel. */
export const GET = route(async () => {
  const { userId } = await requireMember();
  return realtime().clientToken(userId);
});
