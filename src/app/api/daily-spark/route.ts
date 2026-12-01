import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { dailySpark } from "@/lib/services/spark";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return dailySpark(userId);
});
