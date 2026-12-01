import { z } from "zod";
import { route, body } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";

const schema = z.object({
  likes: z.boolean(),
  matches: z.boolean(),
  messages: z.boolean(),
  friends: z.boolean(),
  hangouts: z.boolean(),
  quietHoursStart: z.number().int().min(0).max(1439).nullable(),
  quietHoursEnd: z.number().int().min(0).max(1439).nullable(),
});

export const GET = route(async () => {
  const { userId } = await requireUser();
  const p = await db.notificationPreference.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
  const { userId: _u, updatedAt: _t, ...rest } = p;
  return rest;
});
export const PUT = route(async (req) => {
  const { userId } = await requireUser();
  const input = await body(req, schema);
  await db.notificationPreference.upsert({
    where: { userId },
    create: { userId, ...input },
    update: input,
  });
  return { ok: true };
});
