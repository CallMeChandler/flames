import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import {
  decideReply,
  deleteOwnMissedConnection,
  replyToMissedConnection,
  withdrawReply,
} from "@/lib/services/missed-connections";

/** [id] is a post id for reply/withdraw/delete, and a reply id for accept/dismiss. */
export const POST = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  switch (params.action) {
    case "reply":
      await replyToMissedConnection(userId, params.id);
      return { ok: true };
    case "withdraw":
      await withdrawReply(userId, params.id);
      return { ok: true };
    case "delete":
      await deleteOwnMissedConnection(userId, params.id);
      return { ok: true };
    case "accept":
    case "dismiss":
      return decideReply(userId, z.string().parse(params.id), params.action === "accept");
  }
  throw new AppError("NOT_FOUND", "Unknown action");
});
