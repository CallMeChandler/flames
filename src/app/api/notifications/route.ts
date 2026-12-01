import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";
import { GENERIC_COPY } from "@/lib/notifications";

export const GET = route(async () => {
  const { userId } = await requireUser();
  const rows = await db.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return {
    unread: rows.filter((r) => !r.readAt).length,
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      refId: r.refId,
      text: GENERIC_COPY[r.type],
      read: !!r.readAt,
      createdAt: r.createdAt,
    })),
  };
});
export const POST = route(async () => {
  const { userId } = await requireUser();
  await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { ok: true };
});
