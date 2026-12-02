import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createDoubleDate, listDoubleDates } from "@/lib/services/double-dates";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listDoubleDates(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createDoubleDate(userId, await req.json());
});
