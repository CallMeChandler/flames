import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createUploadIntent, uploadIntentSchema } from "@/lib/services/photos";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createUploadIntent(userId, await body(req, uploadIntentSchema));
});
