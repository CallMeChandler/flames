import "server-only";
import type { Tx } from "@/lib/db";
import type { NotificationType } from "@/generated/prisma/enums";
import { enqueue } from "./outbox";

const CATEGORY: Record<
  NotificationType,
  "likes" | "matches" | "messages" | "friends" | "hangouts" | null
> = {
  NEW_LIKE: "likes",
  NEW_MATCH: "matches",
  NEW_MESSAGE: "messages",
  FRIEND_REQUEST: "friends",
  FRIEND_ACCEPTED: "friends",
  HANGOUT_UPDATE: "hangouts",
  FRIEND_FREE: "hangouts",
  CIRCLE_INVITE: "friends",
  DOUBLE_DATE: "matches",
  MISSED_CONNECTION: "hangouts",
  VERIFICATION_UPDATE: null,
  SAFETY: null,
};

/**
 * Creates a generic in-app notification (type + opaque ref only) and queues realtime + push.
 * Never include names, message text, crush or lifestyle details.
 */
export async function notify(
  tx: Tx,
  userId: string,
  type: NotificationType,
  refId: string | null,
  dedupe: string,
) {
  const prefs = await tx.notificationPreference.findUnique({ where: { userId } });
  const cat = CATEGORY[type];
  if (prefs && cat && prefs[cat] === false) return;
  const n = await tx.notification.create({ data: { userId, type, refId } });
  await enqueue(tx, "notify.realtime", n.id, `notify:rt:${dedupe}:${userId}`, {
    kind: "realtime",
    userIds: [userId],
    event: { type: "notification" },
  });
  if (prefs?.pushEnabled) {
    await enqueue(tx, "notify.push", n.id, `notify:push:${dedupe}:${userId}`, {
      kind: "push",
      userId,
      type,
      refId,
    });
  }
}

export const GENERIC_COPY: Record<NotificationType, string> = {
  NEW_LIKE: "Someone liked your profile",
  NEW_MATCH: "You have a new match",
  NEW_MESSAGE: "You have a new message",
  FRIEND_REQUEST: "You have a new friend request",
  FRIEND_ACCEPTED: "A friend request was accepted",
  HANGOUT_UPDATE: "There's an update to one of your hangouts",
  FRIEND_FREE: "A friend is free right now",
  CIRCLE_INVITE: "You've been invited to a circle",
  DOUBLE_DATE: "There's an update about a double date",
  MISSED_CONNECTION: "There's an update about a missed connection",
  VERIFICATION_UPDATE: "There's an update about your verification",
  SAFETY: "There's an update about your account",
};
