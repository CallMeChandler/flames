import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import {
  cancelHangout,
  decideRequest,
  joinHangout,
  leaveHangout,
  removeParticipant,
} from "@/lib/services/hangouts";

export const POST = route<{ id: string; action: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  switch (params.action) {
    case "join":
      return joinHangout(userId, params.id);
    case "leave":
      await leaveHangout(userId, params.id);
      return { ok: true };
    case "cancel":
      await cancelHangout(userId, params.id);
      return { ok: true };
    case "approve": {
      const b = z
        .object({ userId: z.string(), decision: z.enum(["approve", "decline"]) })
        .parse(await req.json());
      return decideRequest(userId, params.id, b.userId, b.decision);
    }
    case "remove": {
      const b = z.object({ userId: z.string() }).parse(await req.json());
      await removeParticipant(userId, params.id, b.userId);
      return { ok: true };
    }
  }
  throw new AppError("NOT_FOUND", "Unknown action");
});
