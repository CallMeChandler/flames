import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { reportQueue, takeAction } from "@/lib/services/admin";

export const GET = route(async (req) => {
  const { userId } = await requireStaff();
  const s = req.nextUrl.searchParams.get("status");
  const status = s === "IN_REVIEW" || s === "ACTIONED" || s === "DISMISSED" ? s : "OPEN";
  const mine = req.nextUrl.searchParams.get("mine") === "1";
  return { items: await reportQueue(userId, status, { mine }) };
});
export const POST = route(async (req) => {
  const { userId } = await requireStaff();
  await takeAction(userId, await req.json());
  return { ok: true };
});
