import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { markRead, setMute, toggleReaction, typing } from "@/lib/services/chat";
import { createAttachmentIntent, finalizeAttachment } from "@/lib/services/attachments";

export const POST = route<{ id: string; action: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  switch (params.action) {
    case "read": {
      const { messageId } = z.object({ messageId: z.string() }).parse(await req.json());
      await markRead(userId, params.id, messageId);
      return { ok: true };
    }
    case "reactions":
      return toggleReaction(userId, params.id, await req.json());
    case "typing":
      await typing(userId, params.id);
      return { ok: true };
    case "mute":
      await setMute(userId, params.id, await req.json());
      return { ok: true };
    case "attachments":
      return createAttachmentIntent(userId, params.id, await req.json());
    case "attachment-finalize": {
      const { attachmentId } = z.object({ attachmentId: z.string() }).parse(await req.json());
      return finalizeAttachment(userId, params.id, attachmentId);
    }
  }
  throw new AppError("NOT_FOUND", "Unknown action");
});
