import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { createHangout, feed } from "@/lib/services/hangouts";

export const GET = route(async (req) => {
  const { userId } = await requireUser();
  const p = req.nextUrl.searchParams;
  return {
    items: await feed(userId, {
      hotspotId: p.get("hotspotId") ?? undefined,
      category: p.get("category") ?? undefined,
      mine: p.get("mine") === "1",
    }),
  };
});
export const POST = route(async (req) => {
  const { userId } = await requireUser();
  return createHangout(userId, await req.json());
});
