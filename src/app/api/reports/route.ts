import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createReport } from "@/lib/services/safety";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createReport(userId, await req.json());
});
