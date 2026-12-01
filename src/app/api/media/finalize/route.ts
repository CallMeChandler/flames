import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { finalizeUpload } from "@/lib/services/photos";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  const { photoId } = await body(req, z.object({ photoId: z.string().min(1) }));
  return finalizeUpload(userId, photoId);
});
