import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { listHotspots } from "@/lib/services/hangouts";

export const GET = route(async () => {
  await requireUser();
  return { items: await listHotspots() };
});
