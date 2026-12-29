import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { pass, undoPass } from "@/lib/services/spark";

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  await pass(userId, await req.json());
  return { ok: true };
});

export const DELETE = route(async (req) => {
  const { userId } = await requireUser();
  await undoPass(userId, await req.json());
  return { ok: true };
});
