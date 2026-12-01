import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { listConsents, revokeConsent } from "@/lib/services/account";

export const GET = route(async () => {
  const { userId } = await requireUser();
  return { items: await listConsents(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  const { purpose } = await body(req, z.object({ purpose: z.string() }));
  await revokeConsent(userId, purpose);
  return { ok: true };
});
