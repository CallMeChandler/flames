import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { listMessages, sendMessage } from "@/lib/services/chat";

export const GET = route<{ id: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  const p = req.nextUrl.searchParams;
  return listMessages(userId, params.id, p.get("cursor"), p.get("after"));
});
export const POST = route<{ id: string }>(async (req, { params }) => {
  const { userId } = await requireUser();
  return sendMessage(userId, params.id, await req.json());
});
