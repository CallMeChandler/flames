import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { overview } from "@/lib/services/admin";

export const GET = route(async () => {
  const { userId } = await requireStaff();
  return overview(userId);
});
