import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { markRevealSeen, unmatch } from "@/lib/services/matches";

export const POST = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  if (params.action === "unmatch") await unmatch(userId, params.id);
  else if (params.action === "reveal-seen") await markRevealSeen(userId, params.id);
  else throw new AppError("NOT_FOUND", "Unknown action");
  return { ok: true };
});
