import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { startVerification } from "@/lib/services/verification";

export const POST = route(async () => {
  const { userId } = await requireUser();
  return startVerification(userId);
});
