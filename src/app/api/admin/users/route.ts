import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { searchUsers, userSummary } from "@/lib/services/admin";

export const GET = route(async (req) => {
  const { userId } = await requireStaff();
  const id = req.nextUrl.searchParams.get("id");
  if (id) return userSummary(userId, id);
  return { items: await searchUsers(userId, req.nextUrl.searchParams.get("q") ?? "") };
});
