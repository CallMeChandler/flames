import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { decideMissedConnection, missedConnectionQueue } from "@/lib/services/missed-connections";

export const GET = route(async () => {
  const { userId } = await requireStaff();
  return { items: await missedConnectionQueue(userId) };
});
export const POST = route(async (req) => {
  const { userId } = await requireStaff();
  const input = z
    .object({
      postId: z.string(),
      decision: z.enum(["approve", "reject"]),
      reasonCode: z.string().min(2).max(40),
    })
    .parse(await req.json());
  await decideMissedConnection(userId, input.postId, input.decision, input.reasonCode);
  return { ok: true };
});
