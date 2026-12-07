import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { personaThread } from "@/lib/services/personas";

export const GET = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  const p = req.nextUrl.searchParams;
  const personaId = p.get("persona");
  const targetId = p.get("target");
  if (!personaId || !targetId) throw new AppError("VALIDATION", "persona and target are required");
  return personaThread(userId, personaId, targetId);
});
