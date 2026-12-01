import { route } from "@/lib/http/handler";
import { requireMember } from "@/lib/authorization/actor";
import { listMatches } from "@/lib/services/matches";

export const GET = route(async () => {
  const { userId } = await requireMember();
  return { items: await listMatches(userId) };
});
