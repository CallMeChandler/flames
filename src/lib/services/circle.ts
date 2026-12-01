import "server-only";
import { z } from "zod";
import { canonicalPair, db, lockKey, serializable } from "@/lib/db";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { assertMember } from "@/lib/authorization/actor";
import { blockedIds, isBlockedEither } from "@/lib/authorization/blocks";
import { notify } from "@/lib/notifications";
import { enqueue, kickOutbox } from "@/lib/notifications/outbox";
import { canSee, visibleUserIds } from "./visibility";
import { miniProfiles, profileCards } from "./profile-dto";
import { pairLockKey } from "./matches";
import { moderateText } from "./spark";
import { invalidateDoubleDates } from "./double-dates";

// ───────────── Friend requests ─────────────

export async function sendFriendRequest(senderId: string, raw: unknown) {
  const input = z
    .object({ recipientId: z.string().min(1), message: z.string().trim().max(200).optional() })
    .parse(raw);
  await assertMember(senderId, { mode: "CIRCLE" });
  await rateLimit(`friendreq:${senderId}`, 60, 86400);
  if (!(await canSee(senderId, input.recipientId, "CIRCLE")))
    throw new AppError("NOT_FOUND", "This profile isn't available");
  const message = input.message ? moderateText(input.message) : null;
  const out = await serializable(async (tx) => {
    await lockKey(tx, `friend:${pairLockKey(senderId, input.recipientId)}`);
    const [lo, hi] = canonicalPair(senderId, input.recipientId);
    const fr = await tx.friendship.findUnique({
      where: { userLowId_userHighId: { userLowId: lo, userHighId: hi } },
    });
    if (fr?.status === "ACTIVE") throw new AppError("CONFLICT", "You're already friends");
    const reverse = await tx.friendRequest.findFirst({
      where: { senderId: input.recipientId, recipientId: senderId, status: "PENDING" },
    });
    if (reverse) {
      const f = await createFriendshipTx(tx, senderId, input.recipientId);
      await tx.friendRequest.update({
        where: { id: reverse.id },
        data: { status: "ACCEPTED", respondedAt: new Date() },
      });
      return { status: "friends" as const, friendshipId: f.id };
    }
    const dup = await tx.friendRequest.findFirst({
      where: { senderId, recipientId: input.recipientId, status: "PENDING" },
    });
    if (dup) throw new AppError("CONFLICT", "Request already sent");
    const req = await tx.friendRequest.create({
      data: { senderId, recipientId: input.recipientId, message },
    });
    await notify(tx, input.recipientId, "FRIEND_REQUEST", null, `fr:${req.id}`);
    return { status: "sent" as const, requestId: req.id };
  });
  kickOutbox();
  return out;
}

export async function createFriendshipTx(
  tx: Parameters<Parameters<typeof serializable>[0]>[0],
  a: string,
  b: string,
) {
  const [lo, hi] = canonicalPair(a, b);
  const f = await tx.friendship.upsert({
    where: { userLowId_userHighId: { userLowId: lo, userHighId: hi } },
    create: { userLowId: lo, userHighId: hi },
    update: { status: "ACTIVE", removedAt: null },
  });
  const convo = await tx.conversation.upsert({
    where: { friendshipId: f.id },
    create: {
      kind: "FRIEND",
      friendshipId: f.id,
      members: { create: [{ userId: lo }, { userId: hi }] },
    },
    update: { archivedAt: null },
  });
  await tx.conversationMember.updateMany({
    where: { conversationId: convo.id },
    data: { status: "ACTIVE", leftAt: null },
  });
  for (const uid of [lo, hi])
    await notify(
      tx,
      uid,
      "FRIEND_ACCEPTED",
      convo.id,
      `friendship:${f.id}:${f.createdAt.getTime()}`,
    );
  return f;
}

export async function respondFriendRequest(
  userId: string,
  requestId: string,
  action: "accept" | "decline",
) {
  await assertMember(userId, { mode: "CIRCLE" });
  const req = await db.friendRequest.findUnique({ where: { id: requestId } });
  if (!req || req.recipientId !== userId) throw new AppError("NOT_FOUND", "Request not found");
  if (action === "decline") {
    await db.friendRequest.updateMany({
      where: { id: requestId, status: "PENDING" },
      data: { status: "DECLINED", respondedAt: new Date() },
    });
    return { status: "declined" as const };
  }
  if (await isBlockedEither(userId, req.senderId))
    throw new AppError("NOT_FOUND", "This profile isn't available");
  const out = await serializable(async (tx) => {
    await lockKey(tx, `friend:${pairLockKey(userId, req.senderId)}`);
    const fresh = await tx.friendRequest.findUnique({ where: { id: requestId } });
    if (fresh?.status !== "PENDING")
      throw new AppError("CONFLICT", "This request is no longer pending");
    await tx.friendRequest.update({
      where: { id: requestId },
      data: { status: "ACCEPTED", respondedAt: new Date() },
    });
    const f = await createFriendshipTx(tx, userId, req.senderId);
    return { status: "friends" as const, friendshipId: f.id };
  });
  kickOutbox();
  return out;
}

export async function cancelFriendRequest(userId: string, requestId: string) {
  const req = await db.friendRequest.findUnique({ where: { id: requestId } });
  if (!req || req.senderId !== userId) throw new AppError("NOT_FOUND", "Request not found");
  await db.friendRequest.updateMany({
    where: { id: requestId, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
}

export async function friendRequests(userId: string) {
  await assertMember(userId, { mode: "CIRCLE" });
  const [incoming, outgoing] = await Promise.all([
    db.friendRequest.findMany({
      where: { recipientId: userId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    }),
    db.friendRequest.findMany({
      where: { senderId: userId, status: "PENDING" },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  const blocked = await blockedIds(userId);
  const inc = incoming.filter((r) => !blocked.has(r.senderId));
  const cards = await profileCards(inc.map((r) => r.senderId));
  const minis = await miniProfiles(outgoing.map((r) => r.recipientId));
  return {
    incoming: inc
      .map((r) => ({
        id: r.id,
        message: r.message,
        createdAt: r.createdAt,
        profile: cards.find((c) => c.userId === r.senderId)!,
      }))
      .filter((r) => r.profile),
    outgoing: outgoing
      .filter((r) => !blocked.has(r.recipientId))
      .map((r) => ({ id: r.id, createdAt: r.createdAt, profile: minis.get(r.recipientId)! })),
  };
}

export async function listFriends(userId: string) {
  const rows = await db.friendship.findMany({
    where: { status: "ACTIVE", OR: [{ userLowId: userId }, { userHighId: userId }] },
    include: { conversation: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });
  const blocked = await blockedIds(userId);
  const visible = rows.filter(
    (f) => !blocked.has(f.userLowId === userId ? f.userHighId : f.userLowId),
  );
  const minis = await miniProfiles(
    visible.map((f) => (f.userLowId === userId ? f.userHighId : f.userLowId)),
  );
  return visible.map((f) => ({
    id: f.id,
    conversationId: f.conversation?.id ?? null,
    profile: minis.get(f.userLowId === userId ? f.userHighId : f.userLowId)!,
  }));
}

export async function removeFriend(userId: string, friendshipId: string) {
  await db.$transaction(async (tx) => {
    const f = await tx.friendship.findUnique({
      where: { id: friendshipId },
      include: { conversation: true },
    });
    if (!f || (f.userLowId !== userId && f.userHighId !== userId))
      throw new AppError("NOT_FOUND", "Not found");
    await tx.friendship.update({
      where: { id: f.id },
      data: { status: "REMOVED", removedAt: new Date() },
    });
    await invalidateDoubleDates(tx, { friendshipId: f.id });
    if (f.conversation) {
      await tx.conversationMember.updateMany({
        where: { conversationId: f.conversation.id },
        data: { status: "REMOVED", leftAt: new Date() },
      });
      await enqueue(
        tx,
        "conversation.updated",
        f.conversation.id,
        `unfriend:${f.id}:${Date.now()}`,
        {
          kind: "realtime",
          userIds: [f.userLowId, f.userHighId],
          event: { type: "conversation.updated", conversationId: f.conversation.id },
        },
      );
    }
  });
}

// ───────────── Interest circles ─────────────

export async function listCircles(userId: string) {
  await assertMember(userId);
  const circles = await db.circle.findMany({
    where: {
      removedAt: null,
      OR: [
        { visibility: "OPEN" },
        { members: { some: { userId, status: { in: ["ACTIVE", "INVITED"] } } } },
      ],
    },
    include: {
      interest: true,
      _count: { select: { members: { where: { status: "ACTIVE" } } } },
      members: { where: { userId } },
    },
    orderBy: { name: "asc" },
  });
  return circles.map((c) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    visibility: c.visibility,
    interest: c.interest?.label ?? null,
    memberCount: c._count.members,
    myStatus: c.members[0]?.status ?? null,
    isOwner: c.members[0]?.role === "OWNER" && c.members[0]?.status === "ACTIVE",
    isDemo: c.isDemo,
  }));
}

export const circleSchema = z.object({
  name: z.string().trim().min(3).max(40),
  description: z.string().trim().min(10).max(280),
  interestSlug: z.string().optional(),
  visibility: z.enum(["OPEN", "INVITE_ONLY"]),
});

export async function createCircle(userId: string, raw: unknown) {
  const input = circleSchema.parse(raw);
  await assertMember(userId);
  await rateLimit(`circle-create:${userId}`, 5, 86400);
  const interest = input.interestSlug
    ? await db.interest.findUnique({ where: { slug: input.interestSlug } })
    : null;
  const slug = `${input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${crypto.randomUUID().slice(0, 6)}`;
  return db.$transaction(async (tx) => {
    const circle = await tx.circle.create({
      data: {
        slug,
        name: moderateText(input.name),
        description: moderateText(input.description),
        interestId: interest?.id ?? null,
        visibility: input.visibility,
        createdById: userId,
        members: { create: { userId, role: "OWNER", status: "ACTIVE" } },
      },
    });
    await tx.conversation.create({
      data: { kind: "GROUP", circleId: circle.id, members: { create: { userId } } },
    });
    return { id: circle.id };
  });
}

export async function joinCircle(userId: string, circleId: string) {
  await assertMember(userId);
  await db.$transaction(async (tx) => {
    const c = await tx.circle.findUnique({
      where: { id: circleId },
      include: { conversation: true },
    });
    if (!c || c.removedAt) throw new AppError("NOT_FOUND", "Circle not found");
    const me = await tx.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
    });
    if (me?.status === "REMOVED") throw new AppError("FORBIDDEN", "You can't rejoin this circle");
    if (c.visibility === "INVITE_ONLY" && me?.status !== "INVITED")
      throw new AppError("FORBIDDEN", "This circle is invite-only");
    await tx.circleMember.upsert({
      where: { circleId_userId: { circleId, userId } },
      create: { circleId, userId, status: "ACTIVE" },
      update: { status: "ACTIVE" },
    });
    if (c.conversation)
      await tx.conversationMember.upsert({
        where: { conversationId_userId: { conversationId: c.conversation.id, userId } },
        create: { conversationId: c.conversation.id, userId },
        update: { status: "ACTIVE", leftAt: null },
      });
  });
}

export async function leaveCircle(userId: string, circleId: string) {
  await db.$transaction(async (tx) => {
    const m = await tx.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId } },
    });
    if (!m || !["ACTIVE", "INVITED"].includes(m.status))
      throw new AppError("NOT_FOUND", "Not a member");
    await tx.circleMember.update({
      where: { id: m.id },
      data: { status: m.status === "INVITED" ? "DECLINED" : "LEFT" },
    });
    const c = await tx.conversation.findUnique({ where: { circleId } });
    if (c)
      await tx.conversationMember.updateMany({
        where: { conversationId: c.id, userId },
        data: { status: "LEFT", leftAt: new Date() },
      });
  });
}

/** Explicit invitations only: owners may invite their own friends. */
export async function inviteToCircle(userId: string, circleId: string, inviteeId: string) {
  await assertMember(userId);
  const owner = await db.circleMember.findUnique({
    where: { circleId_userId: { circleId, userId } },
  });
  if (owner?.role !== "OWNER" || owner.status !== "ACTIVE")
    throw new AppError("FORBIDDEN", "Only the circle owner can invite");
  const circle = await db.circle.findUnique({ where: { id: circleId } });
  if (!circle || circle.removedAt) throw new AppError("NOT_FOUND", "Circle not found");
  const [lo, hi] = canonicalPair(userId, inviteeId);
  const friends = await db.friendship.findFirst({
    where: { userLowId: lo, userHighId: hi, status: "ACTIVE" },
  });
  if (!friends) throw new AppError("FORBIDDEN", "You can only invite friends");
  if (await isBlockedEither(userId, inviteeId)) throw new AppError("NOT_FOUND", "Not available");
  await db.$transaction(async (tx) => {
    const existing = await tx.circleMember.findUnique({
      where: { circleId_userId: { circleId, userId: inviteeId } },
    });
    if (existing && ["ACTIVE", "INVITED", "REMOVED"].includes(existing.status)) return;
    await tx.circleMember.upsert({
      where: { circleId_userId: { circleId, userId: inviteeId } },
      create: { circleId, userId: inviteeId, status: "INVITED", invitedById: userId },
      update: { status: "INVITED", invitedById: userId },
    });
    await notify(
      tx,
      inviteeId,
      "CIRCLE_INVITE",
      circleId,
      `circle-invite:${circleId}:${inviteeId}:${Date.now()}`,
    );
  });
  kickOutbox();
}

/**
 * The owner's friends, with where each stands in this circle. Only the owner may call this, and
 * it only ever lists people who are already the owner's friends (never a discovery surface).
 */
export async function circleInviteCandidates(userId: string, circleId: string) {
  await assertMember(userId);
  const owner = await db.circleMember.findUnique({
    where: { circleId_userId: { circleId, userId } },
    include: { circle: { select: { removedAt: true } } },
  });
  if (owner?.role !== "OWNER" || owner.status !== "ACTIVE" || owner.circle.removedAt)
    throw new AppError("FORBIDDEN", "Only the circle owner can invite");
  const friends = await listFriends(userId);
  const ids = friends.map((f) => f.profile.userId);
  const members = await db.circleMember.findMany({
    where: { circleId, userId: { in: ids } },
    select: { userId: true, status: true },
  });
  const status = new Map(members.map((m) => [m.userId, m.status]));
  return friends.map((f) => {
    const s = status.get(f.profile.userId);
    return {
      profile: f.profile,
      // REMOVED people are shown as unavailable without saying why.
      state:
        s === "ACTIVE"
          ? ("MEMBER" as const)
          : s === "INVITED"
            ? ("INVITED" as const)
            : s === "REMOVED"
              ? ("UNAVAILABLE" as const)
              : ("CAN_INVITE" as const),
    };
  });
}

export async function circleSuggestions(userId: string) {
  const ids = await visibleUserIds(userId, "CIRCLE");
  return ids.length;
}
