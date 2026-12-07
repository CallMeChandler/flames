import { z } from "zod";
import { body, route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { listPersonas, personaAct, personaTargets } from "@/lib/services/personas";

/** Staff test personas (ADMIN only, off unless STAFF_TEST_PERSONAS=true). */
export const GET = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  const targets = await personaTargets(userId);
  const target = req.nextUrl.searchParams.get("target") ?? targets[0]?.userId;
  return {
    targets,
    target: target ?? null,
    items: target ? await listPersonas(userId, target) : [],
  };
});

export const POST = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  return personaAct(userId, await body(req, z.unknown()));
});
