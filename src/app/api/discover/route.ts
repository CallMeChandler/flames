import { z } from "zod";
import { route, query } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { discover } from "@/lib/services/spark";

export const GET = route(async (req) => {
  const { userId } = await requireUser();
  const q = query(
    req,
    z.object({
      mode: z.enum(["SPARK", "CIRCLE"]),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(20).optional(),
    }),
  );
  return discover(userId, q.mode, q.cursor, q.limit ?? 10);
});
