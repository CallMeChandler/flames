import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { auditLog } from "@/lib/services/admin";

export const GET = route(async () => {
  const { userId } = await requireStaff("ADMIN");
  return { items: await auditLog(userId) };
});
