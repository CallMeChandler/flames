import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import {
  createMissedConnection,
  missedConnectionsForHangout,
} from "@/lib/services/missed-connections";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const { userId } = await requireUser();
  return missedConnectionsForHangout(userId, params.id);
});
export const POST = route<{ id: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  return createMissedConnection(userId, params.id, await req.json());
});
