import "server-only";
import { z } from "zod";
import { canonicalPair, db, type Tx } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { blockedIds, isBlockedEither } from "@/lib/authorization/blocks";
import { assertMember as assertCommunityMember } from "@/lib/authorization/actor";
import { notify } from "@/lib/notifications";
import { enqueue, kickOutbox } from "@/lib/notifications/outbox";
import { realtime } from "@/lib/realtime";
import { READ_URL_TTL, storage } from "@/lib/storage";
import { MESSAGE_MAX } from "@/lib/validation/domain";
import { env } from "@/lib/env";
import { GIF_ID, gifs, gifsEnabled, gifUrl } from "@/lib/gifs";
import { miniProfiles } from "./profile-dto";
import { moderateText } from "./spark";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "🔥", "👍"] as const;

/** Membership is the only path to conversation content. Inactive members get NOT_FOUND. */
export async function requireConversationMember(
  userId: string,
  conversationId: string,
  client: Tx | typeof db = db,
) {
  const m = await client.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { conversation: true },
  });
  if (!m || m.status !== "ACTIVE") throw new AppError("NOT_FOUND", "Conversation not found");
  return m;
}

export async function listConversations(userId: string) {
  await assertCommunityMember(userId);
  const memberships = await db.conversationMember.findMany({
    where: { userId, status: "ACTIVE" },
    include: {
      conversation: {
        include: {
          members: { where: { status: "ACTIVE" }, select: { userId: true } },
          hangout: { select: { title: true, status: true } },
          circle: { select: { name: true } },
          messages: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 1,
            select: {
              id: true,
              body: true,
              type: true,
              senderId: true,
              createdAt: true,
              deletedAt: true,
            },
          },
        },
      },
    },
  });
  const blocked = await blockedIds(userId);
  const otherIds = memberships
    .filter((m) => m.conversation.kind === "DATING" || m.conversation.kind === "FRIEND")
    .map((m) => m.conversation.members.find((x) => x.userId !== userId)?.userId)
    .filter((x): x is string => !!x);
  const minis = await miniProfiles(otherIds);
  const unread = await db.$queryRaw<{ conversationId: string; n: bigint }[]>`
    SELECT m."conversationId", count(*) AS n FROM "message" m
    JOIN "conversation_member" cm ON cm."conversationId" = m."conversationId" AND cm."userId" = ${userId}
    WHERE cm."status" = 'ACTIVE' AND (m."senderId" IS NULL OR m."senderId" <> ${userId})
      AND (cm."lastReadAt" IS NULL OR m."createdAt" > cm."lastReadAt") AND m."deletedAt" IS NULL
    GROUP BY m."conversationId"`;
  const unreadMap = new Map(unread.map((u) => [u.conversationId, Number(u.n)]));
  return memberships
    .map((m) => {
      const c = m.conversation;
      const otherId = c.members.find((x) => x.userId !== userId)?.userId;
      const other = otherId ? minis.get(otherId) : undefined;
      if (
        (c.kind === "DATING" || c.kind === "FRIEND") &&
        (!other || (otherId && blocked.has(otherId)))
      )
        return null;
      const last = c.messages[0];
      const lastHidden = last?.senderId && blocked.has(last.senderId);
      return {
        id: c.id,
        kind: c.kind,
        title:
          c.kind === "HANGOUT"
            ? (c.hangout?.title ?? "Hangout")
            : c.kind === "GROUP"
              ? (c.circle?.name ?? "Group")
              : c.kind === "DOUBLE_DATE"
                ? "Double date"
                : (other?.displayName ?? ""),
        photoUrl: other?.photoUrl ?? null,
        archived: !!c.archivedAt,
        muted: !!m.mutedUntil && m.mutedUntil > new Date(),
        unread: unreadMap.get(c.id) ?? 0,
        lastMessage:
          last && !lastHidden
            ? {
                body: last.deletedAt
                  ? "Message deleted"
                  : last.type === "IMAGE"
                    ? "📷 Photo"
                    : last.type === "GIF"
                      ? "GIF"
                      : last.body.slice(0, 80),
                at: last.createdAt,
                mine: last.senderId === userId,
              }
            : null,
        updatedAt: last?.createdAt ?? c.createdAt,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function conversationDetail(userId: string, conversationId: string) {
  const m = await requireConversationMember(userId, conversationId);
  const members = await db.conversationMember.findMany({
    where: { conversationId, status: "ACTIVE" },
    select: { userId: true, lastReadMessageId: true, readReceipts: true },
  });
  const blocked = await blockedIds(userId);
  const minis = await miniProfiles(members.map((x) => x.userId));
  const c = m.conversation;
  const extra =
    c.kind === "DATING"
      ? { matchId: c.matchId }
      : c.kind === "FRIEND"
        ? { friendshipId: c.friendshipId }
        : c.kind === "HANGOUT"
          ? { hangoutId: c.hangoutId }
          : c.kind === "DOUBLE_DATE"
            ? { doubleDateId: c.doubleDateId }
            : { circleId: c.circleId };
  const meReceipts = m.readReceipts;
  const groupName =
    c.kind === "HANGOUT" && c.hangoutId
      ? (await db.hangout.findUnique({ where: { id: c.hangoutId }, select: { title: true } }))
          ?.title
      : c.kind === "GROUP" && c.circleId
        ? (await db.circle.findUnique({ where: { id: c.circleId }, select: { name: true } }))?.name
        : null;
  return {
    id: c.id,
    kind: c.kind,
    groupName: c.kind === "DOUBLE_DATE" ? "Double date" : (groupName ?? null),
    archived: !!c.archivedAt,
    muted: !!m.mutedUntil && m.mutedUntil > new Date(),
    ...extra,
    members: members
      .filter((x) => !blocked.has(x.userId))
      .map((x) => ({
        userId: x.userId,
        displayName: minis.get(x.userId)?.displayName ?? "",
        photoUrl: minis.get(x.userId)?.photoUrl ?? null,
        isMe: x.userId === userId,
        // Read receipts are reciprocal: only shown when both people have them on.
        lastReadMessageId:
          x.userId !== userId && meReceipts && x.readReceipts ? x.lastReadMessageId : null,
      })),
  };
}

const PAGE = 30;
export async function listMessages(
  userId: string,
  conversationId: string,
  cursor?: string | null,
  after?: string | null,
) {
  await requireConversationMember(userId, conversationId);
  const blocked = [...(await blockedIds(userId))];
  const where: Prisma.MessageWhereInput = {
    conversationId,
    ...(blocked.length ? { NOT: { senderId: { in: blocked } } } : {}),
  };
  let rows;
  if (after) {
    // Reconnect catch-up: everything newer than the last message the client has.
    const ref = await db.message.findFirst({ where: { id: after, conversationId } });
    rows = await db.message.findMany({
      where: {
        ...where,
        ...(ref
          ? {
              OR: [
                { createdAt: { gt: ref.createdAt } },
                { createdAt: ref.createdAt, id: { gt: ref.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 200,
      include: messageInclude,
    });
    return { items: await present(rows, userId), nextCursor: null };
  }
  const c = cursor ? await db.message.findFirst({ where: { id: cursor, conversationId } }) : null;
  rows = await db.message.findMany({
    where: {
      ...where,
      ...(c
        ? { OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }] }
        : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE + 1,
    include: messageInclude,
  });
  const hasMore = rows.length > PAGE;
  const page = rows.slice(0, PAGE).reverse();
  return { items: await present(page, userId), nextCursor: hasMore ? page[0]!.id : null };
}

const messageInclude = {
  reactions: { select: { emoji: true, userId: true } },
  replyTo: { select: { id: true, body: true, senderId: true, deletedAt: true } },
  attachments: {
    where: { scanStatus: "CLEAN" as const },
    select: { id: true, objectKey: true, mimeType: true, width: true, height: true },
  },
} satisfies Prisma.MessageInclude;

type Row = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;
async function present(rows: Row[], userId: string) {
  const s = storage();
  return Promise.all(
    rows.map(async (m) => ({
      id: m.id,
      clientMessageId: m.senderId === userId ? m.clientMessageId : null,
      senderId: m.senderId,
      mine: m.senderId === userId,
      type: m.type,
      body: m.deletedAt ? "" : m.body,
      gif: m.gifId && !m.deletedAt ? { id: m.gifId, url: gifUrl(m.gifId) } : null,
      deleted: !!m.deletedAt,
      createdAt: m.createdAt,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            body: m.replyTo.deletedAt ? "Message deleted" : m.replyTo.body.slice(0, 120),
            senderId: m.replyTo.senderId,
          }
        : null,
      reactions: Object.entries(
        m.reactions.reduce<Record<string, { count: number; mine: boolean }>>((acc, r) => {
          acc[r.emoji] ??= { count: 0, mine: false };
          acc[r.emoji]!.count++;
          if (r.userId === userId) acc[r.emoji]!.mine = true;
          return acc;
        }, {}),
      ).map(([emoji, v]) => ({ emoji, ...v })),
      attachments: m.deletedAt
        ? []
        : await Promise.all(
            m.attachments.map(async (a) => ({
              id: a.id,
              url: await s.readUrl(a.objectKey, READ_URL_TTL),
              mimeType: a.mimeType,
              width: a.width,
              height: a.height,
            })),
          ),
    })),
  );
}

export const sendSchema = z
  .object({
    clientMessageId: z.string().min(8).max(64),
    body: z.string().trim().max(MESSAGE_MAX).default(""),
    replyToId: z.string().optional().nullable(),
    attachmentId: z.string().optional().nullable(),
    gifId: z.string().regex(GIF_ID).optional().nullable(),
  })
  .refine((v) => v.body.length > 0 || v.attachmentId || v.gifId, {
    message: "Message can't be empty",
    path: ["body"],
  })
  .refine((v) => !(v.attachmentId && v.gifId), {
    message: "Send a photo or a GIF, not both",
    path: ["gifId"],
  });

/** Checks the relationship behind a conversation is still live (match/friendship/hangout). */
export async function assertCanWrite(
  tx: Tx,
  userId: string,
  c: {
    id: string;
    kind: string;
    matchId: string | null;
    friendshipId: string | null;
    hangoutId: string | null;
    doubleDateId?: string | null;
    archivedAt: Date | null;
  },
) {
  if (c.archivedAt) throw new AppError("FORBIDDEN", "This conversation is closed");
  if (c.kind === "DOUBLE_DATE") {
    const d = await tx.doubleDate.findUnique({ where: { id: c.doubleDateId! } });
    if (d?.status !== "CONFIRMED") throw new AppError("FORBIDDEN", "This conversation is closed");
  }
  const others = await tx.conversationMember.findMany({
    where: { conversationId: c.id, status: "ACTIVE", userId: { not: userId } },
    select: { userId: true },
  });
  if (c.kind === "DATING") {
    const m = await tx.match.findUnique({ where: { id: c.matchId! } });
    if (m?.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This conversation is closed");
  }
  if (c.kind === "FRIEND") {
    const f = await tx.friendship.findUnique({ where: { id: c.friendshipId! } });
    if (f?.status !== "ACTIVE") throw new AppError("FORBIDDEN", "This conversation is closed");
  }
  if (c.kind === "HANGOUT") {
    const h = await tx.hangout.findUnique({ where: { id: c.hangoutId! } });
    if (!h || h.status === "CANCELLED")
      throw new AppError("FORBIDDEN", "This hangout was cancelled");
  }
  if (
    (c.kind === "DATING" || c.kind === "FRIEND") &&
    others[0] &&
    (await isBlockedEither(userId, others[0].userId, tx))
  )
    throw new AppError("FORBIDDEN", "You can't message this person");
  return others.map((o) => o.userId);
}

export async function sendMessage(userId: string, conversationId: string, raw: unknown) {
  const input = sendSchema.parse(raw);
  await assertCommunityMember(userId);
  // Idempotent retry: same client id returns the original message, no duplicate.
  const existing = await db.message.findUnique({
    where: {
      senderId_conversationId_clientMessageId: {
        senderId: userId,
        conversationId,
        clientMessageId: input.clientMessageId,
      },
    },
  });
  if (existing) {
    await requireConversationMember(userId, conversationId);
    return { id: existing.id, duplicate: true };
  }
  await rateLimit(`msg:${userId}`, 40, 60);
  const body = input.body ? moderateText(input.body) : "";
  if (input.attachmentId && !env().FEATURE_CHAT_IMAGES)
    throw new AppError("FORBIDDEN", "Photos in chat aren't available yet");
  if (input.gifId) {
    if (!gifsEnabled()) throw new AppError("FORBIDDEN", "GIFs aren't available yet");
    if (!(await gifs().get(input.gifId)))
      throw new AppError("VALIDATION", "That GIF isn't available");
  }
  try {
    const msg = await db.$transaction(async (tx) => {
      const member = await requireConversationMember(userId, conversationId, tx);
      const recipients = await assertCanWrite(tx, userId, member.conversation);
      if (input.replyToId) {
        const r = await tx.message.findUnique({ where: { id: input.replyToId } });
        if (!r || r.conversationId !== conversationId)
          throw new AppError("VALIDATION", "Invalid reply");
      }
      const m = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          body,
          type: input.attachmentId ? "IMAGE" : input.gifId ? "GIF" : "TEXT",
          gifId: input.gifId ?? null,
          clientMessageId: input.clientMessageId,
          replyToId: input.replyToId ?? null,
        },
      });
      if (input.attachmentId) {
        // Only the uploader's own, scanned-clean, unsent image for THIS conversation. The
        // conditional update also stops one upload being attached to two messages.
        const claimed = await tx.attachment.updateMany({
          where: {
            id: input.attachmentId,
            uploaderId: userId,
            conversationId,
            scanStatus: "CLEAN",
            messageId: null,
          },
          data: { messageId: m.id },
        });
        if (claimed.count !== 1)
          throw new AppError(
            "VALIDATION",
            "That photo isn't ready to send. Try attaching it again.",
          );
      }
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: m.createdAt },
      });
      await tx.conversationMember.update({
        where: { id: member.id },
        data: { lastReadAt: m.createdAt, lastReadMessageId: m.id },
      });
      await enqueue(tx, "message.created", m.id, `msg:${m.id}`, {
        kind: "realtime",
        userIds: [userId, ...recipients],
        event: { type: "message.created", conversationId, messageId: m.id },
      });
      // Generic notifications for recipients who haven't muted and haven't blocked the sender.
      const muted = await tx.conversationMember.findMany({
        where: { conversationId, userId: { in: recipients }, mutedUntil: { gt: new Date() } },
        select: { userId: true },
      });
      const mutedSet = new Set(muted.map((x) => x.userId));
      const blockers = await tx.block.findMany({
        where: { actorId: { in: recipients }, targetId: userId },
        select: { actorId: true },
      });
      const blockerSet = new Set(blockers.map((b) => b.actorId));
      for (const r of recipients) {
        if (mutedSet.has(r) || blockerSet.has(r)) continue;
        await notify(tx, r, "NEW_MESSAGE", conversationId, `msg:${m.id}`);
      }
      return m;
    });
    kickOutbox();
    return { id: msg.id, duplicate: false };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const dup = await db.message.findUnique({
        where: {
          senderId_conversationId_clientMessageId: {
            senderId: userId,
            conversationId,
            clientMessageId: input.clientMessageId,
          },
        },
      });
      if (dup) return { id: dup.id, duplicate: true };
    }
    throw err;
  }
}

export async function toggleReaction(userId: string, conversationId: string, raw: unknown) {
  const { messageId, emoji } = z
    .object({ messageId: z.string(), emoji: z.enum(REACTIONS) })
    .parse(raw);
  await requireConversationMember(userId, conversationId);
  const msg = await db.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.conversationId !== conversationId)
    throw new AppError("NOT_FOUND", "Message not found");
  const existing = await db.reaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId, emoji } },
  });
  const members = await db.conversationMember.findMany({
    where: { conversationId, status: "ACTIVE" },
    select: { userId: true },
  });
  await db.$transaction(async (tx) => {
    if (existing) await tx.reaction.delete({ where: { id: existing.id } });
    else await tx.reaction.create({ data: { messageId, userId, emoji } });
    await enqueue(
      tx,
      "message.updated",
      messageId,
      `react:${messageId}:${userId}:${emoji}:${Date.now()}`,
      {
        kind: "realtime",
        userIds: members.map((m) => m.userId),
        event: { type: "message.updated", conversationId, messageId },
      },
    );
  });
  kickOutbox();
  return { reacted: !existing };
}

export async function deleteOwnMessage(userId: string, conversationId: string, messageId: string) {
  await requireConversationMember(userId, conversationId);
  const msg = await db.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.conversationId !== conversationId || msg.senderId !== userId)
    throw new AppError("NOT_FOUND", "Message not found");
  await db.message.update({
    where: { id: messageId },
    data: { deletedAt: new Date(), body: "", gifId: null },
  });
  await purgeMessageMedia(messageId);
}

/** Deleting a message deletes its image from storage too, not just the reference to it. */
export async function purgeMessageMedia(messageId: string) {
  const atts = await db.attachment.findMany({
    where: { messageId },
    select: { id: true, objectKey: true },
  });
  for (const a of atts)
    await storage()
      .delete(a.objectKey)
      .catch(() => {});
  if (atts.length) await db.attachment.deleteMany({ where: { id: { in: atts.map((a) => a.id) } } });
}

export async function markRead(userId: string, conversationId: string, messageId: string) {
  const m = await requireConversationMember(userId, conversationId);
  const msg = await db.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.conversationId !== conversationId)
    throw new AppError("NOT_FOUND", "Message not found");
  if (m.lastReadAt && m.lastReadAt >= msg.createdAt) return;
  await db.conversationMember.update({
    where: { id: m.id },
    data: { lastReadAt: msg.createdAt, lastReadMessageId: msg.id },
  });
  const others = await db.conversationMember.findMany({
    where: { conversationId, status: "ACTIVE", userId: { not: userId } },
    select: { userId: true },
  });
  if (m.readReceipts)
    await realtime()
      .publish(
        others.map((o) => o.userId),
        { type: "conversation.updated", conversationId },
      )
      .catch(() => {});
}

export async function setMute(userId: string, conversationId: string, raw: unknown) {
  const { hours } = z
    .object({
      hours: z
        .number()
        .int()
        .min(0)
        .max(24 * 365),
    })
    .parse(raw);
  const m = await requireConversationMember(userId, conversationId);
  await db.conversationMember.update({
    where: { id: m.id },
    data: { mutedUntil: hours === 0 ? null : new Date(Date.now() + hours * 3600_000) },
  });
}

/** Typing indicators are ephemeral (never stored) and only relayed to current members. */
export async function typing(userId: string, conversationId: string) {
  await requireConversationMember(userId, conversationId);
  await rateLimit(`typing:${userId}`, 30, 60);
  const others = await db.conversationMember.findMany({
    where: { conversationId, status: "ACTIVE", userId: { not: userId } },
    select: { userId: true },
  });
  const blocked = await blockedIds(userId);
  await realtime().publish(
    others.map((o) => o.userId).filter((id) => !blocked.has(id)),
    { type: "typing", conversationId, userId },
  );
}

export function pairKey(a: string, b: string) {
  return canonicalPair(a, b).join(":");
}
