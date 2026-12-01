import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import {
  circleInviteCandidates,
  inviteToCircle,
  joinCircle,
  leaveCircle,
} from "@/lib/services/circle";

export const GET = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  if (params.action !== "invitees") throw new AppError("NOT_FOUND", "Unknown action");
  return { items: await circleInviteCandidates(userId, params.id) };
});

export const POST = route<{ id: string; action: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  if (params.action === "join") await joinCircle(userId, params.id);
  else if (params.action === "leave") await leaveCircle(userId, params.id);
  else if (params.action === "invite") {
    const { userId: invitee } = z.object({ userId: z.string() }).parse(await req.json());
    await inviteToCircle(userId, params.id, invitee);
  } else throw new AppError("NOT_FOUND", "Unknown action");
  return { ok: true };
});
