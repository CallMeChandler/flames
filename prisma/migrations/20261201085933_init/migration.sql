-- CreateEnum
CREATE TYPE "ProfileStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('WOMAN', 'MAN', 'NONBINARY', 'SELF_DESCRIBED');

-- CreateEnum
CREATE TYPE "EligibilityState" AS ENUM ('NOT_STARTED', 'PENDING', 'APPROVED', 'DENIED');

-- CreateEnum
CREATE TYPE "PhotoVerificationStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'PASSED', 'FAILED', 'REVIEW_REQUIRED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "Mode" AS ENUM ('SPARK', 'CIRCLE', 'HANGOUTS');

-- CreateEnum
CREATE TYPE "ModeVisibility" AS ENUM ('VISIBLE', 'INCOGNITO');

-- CreateEnum
CREATE TYPE "DealbreakerUnknown" AS ENUM ('INCLUDE', 'EXCLUDE');

-- CreateEnum
CREATE TYPE "LifestyleCategory" AS ENUM ('DRINKING', 'SMOKING', 'CANNABIS', 'PARTYING', 'FITNESS', 'SLEEP');

-- CreateEnum
CREATE TYPE "LifestyleVisibility" AS ENUM ('PRIVATE', 'MATCH_ONLY', 'PUBLIC');

-- CreateEnum
CREATE TYPE "PhotoStatus" AS ENUM ('QUARANTINED', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'REMOVED');

-- CreateEnum
CREATE TYPE "ModerationState" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LikeStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DISMISSED', 'WITHDRAWN', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "CrushStatus" AS ENUM ('ACTIVE', 'REMOVED', 'CONSUMED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('ACTIVE', 'UNMATCHED');

-- CreateEnum
CREATE TYPE "MatchSource" AS ENUM ('LIKE', 'CRUSH');

-- CreateEnum
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'INVALIDATED');

-- CreateEnum
CREATE TYPE "FriendshipStatus" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "ConversationKind" AS ENUM ('DATING', 'FRIEND', 'HANGOUT', 'GROUP');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('ACTIVE', 'LEFT', 'REMOVED');

-- CreateEnum
CREATE TYPE "MessageType" AS ENUM ('TEXT', 'IMAGE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('PENDING', 'CLEAN', 'REJECTED');

-- CreateEnum
CREATE TYPE "HangoutStatus" AS ENUM ('DRAFT', 'OPEN', 'CANCELLED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "HangoutJoinPolicy" AS ENUM ('OPEN', 'APPROVAL');

-- CreateEnum
CREATE TYPE "HangoutVisibility" AS ENUM ('MEMBERS', 'FRIENDS');

-- CreateEnum
CREATE TYPE "HangoutMemberStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'DECLINED', 'LEFT', 'REMOVED');

-- CreateEnum
CREATE TYPE "HangoutRole" AS ENUM ('HOST', 'PARTICIPANT');

-- CreateEnum
CREATE TYPE "CircleVisibility" AS ENUM ('OPEN', 'INVITE_ONLY');

-- CreateEnum
CREATE TYPE "CircleRole" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "CircleMemberStatus" AS ENUM ('INVITED', 'ACTIVE', 'LEFT', 'REMOVED', 'DECLINED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('USER', 'MESSAGE', 'HANGOUT', 'PHOTO', 'PROMPT_ANSWER');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('HARASSMENT', 'IMPERSONATION', 'SPAM', 'NONCONSENSUAL_IMAGERY', 'EXPLOITATION', 'SUBSTANCE_PROCUREMENT', 'UNSAFE_MEETUP', 'UNDERAGE', 'HATE', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'ACTIONED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "StaffRoleKind" AS ENUM ('MODERATOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "VerificationSessionState" AS ENUM ('CREATED', 'SUCCEEDED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('TERMS', 'PRIVACY', 'AGE_DECLARATION', 'BIOMETRIC_VERIFICATION', 'LIFESTYLE_MATCHING', 'PUSH_NOTIFICATIONS');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('NEW_LIKE', 'NEW_MATCH', 'NEW_MESSAGE', 'FRIEND_REQUEST', 'FRIEND_ACCEPTED', 'HANGOUT_UPDATE', 'CIRCLE_INVITE', 'VERIFICATION_UPDATE', 'SAFETY');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('OPEN', 'UPHELD', 'OVERTURNED');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "lastRequest" BIGINT NOT NULL,

    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile" (
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "dob" DATE NOT NULL,
    "pronouns" TEXT,
    "gender" "Gender",
    "genderSelfDescription" TEXT,
    "course" TEXT,
    "branch" TEXT,
    "graduationYear" INTEGER,
    "campus" TEXT NOT NULL DEFAULT 'BIT_MESRA',
    "status" "ProfileStatus" NOT NULL DEFAULT 'DRAFT',
    "onboardingStep" TEXT NOT NULL DEFAULT 'details',
    "onboardingCompletedAt" TIMESTAMP(3),
    "lastActiveDay" DATE,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "eligibility" (
    "userId" TEXT NOT NULL,
    "ageStatus" "EligibilityState" NOT NULL DEFAULT 'NOT_STARTED',
    "ageMethod" TEXT,
    "campusStatus" "EligibilityState" NOT NULL DEFAULT 'NOT_STARTED',
    "campusMethod" TEXT,
    "photoStatus" "PhotoVerificationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "verifiedAt" TIMESTAMP(3),
    "photoExpiresAt" TIMESTAMP(3),
    "policyVersion" TEXT NOT NULL DEFAULT '2026-12-v1',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "eligibility_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "staff_role" (
    "userId" TEXT NOT NULL,
    "role" "StaffRoleKind" NOT NULL,
    "grantedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_role_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "consent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "version" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "consent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mode_preference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "visibility" "ModeVisibility" NOT NULL DEFAULT 'VISIBLE',
    "seekingGenders" "Gender"[],
    "ageMin" INTEGER NOT NULL DEFAULT 18,
    "ageMax" INTEGER NOT NULL DEFAULT 30,
    "intention" TEXT,
    "dealbreakers" JSONB NOT NULL DEFAULT '[]',
    "dealbreakerUnknown" "DealbreakerUnknown" NOT NULL DEFAULT 'INCLUDE',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mode_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "PhotoStatus" NOT NULL DEFAULT 'QUARANTINED',
    "verificationState" "PhotoVerificationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "faceMatch" BOOLEAN,
    "contentHash" TEXT,
    "mimeType" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "sizeBytes" INTEGER,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_definition" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "prompt_definition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prompt_answer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "moderation" "ModerationState" NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prompt_answer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interest" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,

    CONSTRAINT "interest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_interest" (
    "userId" TEXT NOT NULL,
    "interestId" TEXT NOT NULL,

    CONSTRAINT "user_interest_pkey" PRIMARY KEY ("userId","interestId")
);

-- CreateTable
CREATE TABLE "lifestyle_preference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "LifestyleCategory" NOT NULL,
    "value" TEXT,
    "visibility" "LifestyleVisibility" NOT NULL DEFAULT 'PRIVATE',
    "matchingConsent" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lifestyle_preference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profile_hotspot" (
    "userId" TEXT NOT NULL,
    "hotspotId" TEXT NOT NULL,

    CONSTRAINT "profile_hotspot_pkey" PRIMARY KEY ("userId","hotspotId")
);

-- CreateTable
CREATE TABLE "verification_session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerSessionId" TEXT NOT NULL,
    "state" "VerificationSessionState" NOT NULL DEFAULT 'CREATED',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "outcome" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "like" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "targetPhotoId" TEXT,
    "targetPromptAnswerId" TEXT,
    "comment" TEXT,
    "status" "LikeStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "like_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pass" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "pass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crush" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "status" "CrushStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),

    CONSTRAINT "crush_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match" (
    "id" TEXT NOT NULL,
    "userLowId" TEXT NOT NULL,
    "userHighId" TEXT NOT NULL,
    "mode" "Mode" NOT NULL DEFAULT 'SPARK',
    "status" "MatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "source" "MatchSource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unmatchedAt" TIMESTAMP(3),
    "unmatchedById" TEXT,
    "lowRevealSeenAt" TIMESTAMP(3),
    "highRevealSeenAt" TIMESTAMP(3),

    CONSTRAINT "match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_spark" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "recommendedUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_spark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friend_request" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "message" TEXT,
    "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "friend_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friendship" (
    "id" TEXT NOT NULL,
    "userLowId" TEXT NOT NULL,
    "userHighId" TEXT NOT NULL,
    "status" "FriendshipStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" TIMESTAMP(3),

    CONSTRAINT "friendship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "interestId" TEXT,
    "visibility" "CircleVisibility" NOT NULL DEFAULT 'OPEN',
    "createdById" TEXT NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "circle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "circle_member" (
    "id" TEXT NOT NULL,
    "circleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CircleRole" NOT NULL DEFAULT 'MEMBER',
    "status" "CircleMemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "invitedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "circle_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation" (
    "id" TEXT NOT NULL,
    "kind" "ConversationKind" NOT NULL,
    "matchId" TEXT,
    "friendshipId" TEXT,
    "hangoutId" TEXT,
    "circleId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3),

    CONSTRAINT "conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_member" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "MemberStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastReadMessageId" TEXT,
    "lastReadAt" TIMESTAMP(3),
    "mutedUntil" TIMESTAMP(3),
    "readReceipts" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "conversation_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT,
    "type" "MessageType" NOT NULL DEFAULT 'TEXT',
    "body" TEXT NOT NULL,
    "replyToId" TEXT,
    "clientMessageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reaction" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachment" (
    "id" TEXT NOT NULL,
    "messageId" TEXT,
    "uploaderId" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "scanStatus" "ScanStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotspot" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aliases" TEXT[],
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "accessibilityNotes" TEXT,
    "mapX" INTEGER NOT NULL,
    "mapY" INTEGER NOT NULL,
    "imageKey" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hotspot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hangout" (
    "id" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "hotspotId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "joinPolicy" "HangoutJoinPolicy" NOT NULL DEFAULT 'OPEN',
    "visibility" "HangoutVisibility" NOT NULL DEFAULT 'MEMBERS',
    "status" "HangoutStatus" NOT NULL DEFAULT 'OPEN',
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "hangout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hangout_member" (
    "id" TEXT NOT NULL,
    "hangoutId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "HangoutRole" NOT NULL DEFAULT 'PARTICIPANT',
    "status" "HangoutMemberStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "hangout_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "block" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "block_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report" (
    "id" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "targetType" "ReportTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetUserId" TEXT,
    "reason" "ReportReason" NOT NULL,
    "details" TEXT,
    "evidence" JSONB NOT NULL DEFAULT '[]',
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToId" TEXT,
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_action" (
    "id" TEXT NOT NULL,
    "moderatorId" TEXT NOT NULL,
    "targetUserId" TEXT,
    "action" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "notes" TEXT,
    "reportId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_action_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appeal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "moderationActionId" TEXT,
    "body" TEXT NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "appeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "refId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preference" (
    "userId" TEXT NOT NULL,
    "likes" BOOLEAN NOT NULL DEFAULT true,
    "matches" BOOLEAN NOT NULL DEFAULT true,
    "messages" BOOLEAN NOT NULL DEFAULT true,
    "friends" BOOLEAN NOT NULL DEFAULT true,
    "hangouts" BOOLEAN NOT NULL DEFAULT true,
    "pushEnabled" BOOLEAN NOT NULL DEFAULT false,
    "quietHoursStart" INTEGER,
    "quietHoursEnd" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "push_subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_event" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "aggregateId" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "dedupeKey" TEXT NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_rate_limit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "dev_email" (
    "id" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dev_email_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "rate_limit_key_key" ON "rate_limit"("key");

-- CreateIndex
CREATE INDEX "profile_status_idx" ON "profile"("status");

-- CreateIndex
CREATE INDEX "consent_userId_purpose_idx" ON "consent"("userId", "purpose");

-- CreateIndex
CREATE INDEX "mode_preference_mode_enabled_paused_idx" ON "mode_preference"("mode", "enabled", "paused");

-- CreateIndex
CREATE UNIQUE INDEX "mode_preference_userId_mode_key" ON "mode_preference"("userId", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "photo_objectKey_key" ON "photo"("objectKey");

-- CreateIndex
CREATE INDEX "photo_ownerId_status_sortOrder_idx" ON "photo"("ownerId", "status", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_definition_slug_key" ON "prompt_definition"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "prompt_answer_userId_promptId_key" ON "prompt_answer"("userId", "promptId");

-- CreateIndex
CREATE UNIQUE INDEX "interest_slug_key" ON "interest"("slug");

-- CreateIndex
CREATE INDEX "user_interest_interestId_idx" ON "user_interest"("interestId");

-- CreateIndex
CREATE UNIQUE INDEX "lifestyle_preference_userId_category_key" ON "lifestyle_preference"("userId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "verification_session_providerSessionId_key" ON "verification_session"("providerSessionId");

-- CreateIndex
CREATE INDEX "verification_session_userId_createdAt_idx" ON "verification_session"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "like_recipientId_status_createdAt_idx" ON "like"("recipientId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "like_senderId_recipientId_idx" ON "like"("senderId", "recipientId");

-- CreateIndex
CREATE UNIQUE INDEX "pass_actorId_targetId_mode_key" ON "pass"("actorId", "targetId", "mode");

-- CreateIndex
CREATE INDEX "crush_actorId_status_idx" ON "crush"("actorId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "crush_actorId_targetId_key" ON "crush"("actorId", "targetId");

-- CreateIndex
CREATE INDEX "match_userHighId_idx" ON "match"("userHighId");

-- CreateIndex
CREATE UNIQUE INDEX "match_userLowId_userHighId_mode_key" ON "match"("userLowId", "userHighId", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "daily_spark_userId_day_key" ON "daily_spark"("userId", "day");

-- CreateIndex
CREATE INDEX "friend_request_recipientId_status_idx" ON "friend_request"("recipientId", "status");

-- CreateIndex
CREATE INDEX "friend_request_senderId_recipientId_idx" ON "friend_request"("senderId", "recipientId");

-- CreateIndex
CREATE INDEX "friendship_userHighId_idx" ON "friendship"("userHighId");

-- CreateIndex
CREATE UNIQUE INDEX "friendship_userLowId_userHighId_key" ON "friendship"("userLowId", "userHighId");

-- CreateIndex
CREATE UNIQUE INDEX "circle_slug_key" ON "circle"("slug");

-- CreateIndex
CREATE INDEX "circle_member_userId_status_idx" ON "circle_member"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "circle_member_circleId_userId_key" ON "circle_member"("circleId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_matchId_key" ON "conversation"("matchId");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_friendshipId_key" ON "conversation"("friendshipId");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_hangoutId_key" ON "conversation"("hangoutId");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_circleId_key" ON "conversation"("circleId");

-- CreateIndex
CREATE INDEX "conversation_lastMessageAt_idx" ON "conversation"("lastMessageAt");

-- CreateIndex
CREATE INDEX "conversation_member_userId_status_idx" ON "conversation_member"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_member_conversationId_userId_key" ON "conversation_member"("conversationId", "userId");

-- CreateIndex
CREATE INDEX "message_conversationId_createdAt_id_idx" ON "message"("conversationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "message_senderId_conversationId_clientMessageId_key" ON "message"("senderId", "conversationId", "clientMessageId");

-- CreateIndex
CREATE UNIQUE INDEX "reaction_messageId_userId_emoji_key" ON "reaction"("messageId", "userId", "emoji");

-- CreateIndex
CREATE UNIQUE INDEX "attachment_objectKey_key" ON "attachment"("objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "hotspot_slug_key" ON "hotspot"("slug");

-- CreateIndex
CREATE INDEX "hangout_status_startsAt_idx" ON "hangout"("status", "startsAt");

-- CreateIndex
CREATE INDEX "hangout_hotspotId_startsAt_idx" ON "hangout"("hotspotId", "startsAt");

-- CreateIndex
CREATE INDEX "hangout_member_userId_status_idx" ON "hangout_member"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hangout_member_hangoutId_userId_key" ON "hangout_member"("hangoutId", "userId");

-- CreateIndex
CREATE INDEX "block_targetId_idx" ON "block"("targetId");

-- CreateIndex
CREATE UNIQUE INDEX "block_actorId_targetId_key" ON "block"("actorId", "targetId");

-- CreateIndex
CREATE INDEX "report_status_createdAt_idx" ON "report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "moderation_action_targetUserId_idx" ON "moderation_action"("targetUserId");

-- CreateIndex
CREATE INDEX "audit_log_targetType_targetId_idx" ON "audit_log"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "audit_log_actorId_createdAt_idx" ON "audit_log"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "notification_userId_createdAt_idx" ON "notification"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscription_endpoint_key" ON "push_subscription"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscription_userId_idx" ON "push_subscription"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_event_dedupeKey_key" ON "outbox_event"("dedupeKey");

-- CreateIndex
CREATE INDEX "outbox_event_status_nextAttemptAt_idx" ON "outbox_event"("status", "nextAttemptAt");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile" ADD CONSTRAINT "profile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "eligibility" ADD CONSTRAINT "eligibility_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role" ADD CONSTRAINT "staff_role_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent" ADD CONSTRAINT "consent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mode_preference" ADD CONSTRAINT "mode_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo" ADD CONSTRAINT "photo_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_answer" ADD CONSTRAINT "prompt_answer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prompt_answer" ADD CONSTRAINT "prompt_answer_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "prompt_definition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_interest" ADD CONSTRAINT "user_interest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_interest" ADD CONSTRAINT "user_interest_interestId_fkey" FOREIGN KEY ("interestId") REFERENCES "interest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lifestyle_preference" ADD CONSTRAINT "lifestyle_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_hotspot" ADD CONSTRAINT "profile_hotspot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profile_hotspot" ADD CONSTRAINT "profile_hotspot_hotspotId_fkey" FOREIGN KEY ("hotspotId") REFERENCES "hotspot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_session" ADD CONSTRAINT "verification_session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "like" ADD CONSTRAINT "like_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "like" ADD CONSTRAINT "like_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "like" ADD CONSTRAINT "like_targetPhotoId_fkey" FOREIGN KEY ("targetPhotoId") REFERENCES "photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "like" ADD CONSTRAINT "like_targetPromptAnswerId_fkey" FOREIGN KEY ("targetPromptAnswerId") REFERENCES "prompt_answer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass" ADD CONSTRAINT "pass_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pass" ADD CONSTRAINT "pass_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crush" ADD CONSTRAINT "crush_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crush" ADD CONSTRAINT "crush_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_userLowId_fkey" FOREIGN KEY ("userLowId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_userHighId_fkey" FOREIGN KEY ("userHighId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_spark" ADD CONSTRAINT "daily_spark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_userLowId_fkey" FOREIGN KEY ("userLowId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_userHighId_fkey" FOREIGN KEY ("userHighId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle" ADD CONSTRAINT "circle_interestId_fkey" FOREIGN KEY ("interestId") REFERENCES "interest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle" ADD CONSTRAINT "circle_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_member" ADD CONSTRAINT "circle_member_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "circle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_member" ADD CONSTRAINT "circle_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "circle_member" ADD CONSTRAINT "circle_member_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_friendshipId_fkey" FOREIGN KEY ("friendshipId") REFERENCES "friendship"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_hangoutId_fkey" FOREIGN KEY ("hangoutId") REFERENCES "hangout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_circleId_fkey" FOREIGN KEY ("circleId") REFERENCES "circle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_member" ADD CONSTRAINT "conversation_member_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_member" ADD CONSTRAINT "conversation_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reaction" ADD CONSTRAINT "reaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reaction" ADD CONSTRAINT "reaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hangout" ADD CONSTRAINT "hangout_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hangout" ADD CONSTRAINT "hangout_hotspotId_fkey" FOREIGN KEY ("hotspotId") REFERENCES "hotspot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hangout_member" ADD CONSTRAINT "hangout_member_hangoutId_fkey" FOREIGN KEY ("hangoutId") REFERENCES "hangout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hangout_member" ADD CONSTRAINT "hangout_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "block" ADD CONSTRAINT "block_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "block" ADD CONSTRAINT "block_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_action" ADD CONSTRAINT "moderation_action_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "report"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal" ADD CONSTRAINT "appeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal" ADD CONSTRAINT "appeal_moderationActionId_fkey" FOREIGN KEY ("moderationActionId") REFERENCES "moderation_action"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preference" ADD CONSTRAINT "notification_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ───────────── Hand-written invariants (not expressible in Prisma schema) ─────────────

-- Canonical pairs: low < high (also forbids self-links).
ALTER TABLE "match" ADD CONSTRAINT "match_canonical_pair" CHECK ("userLowId" < "userHighId");
ALTER TABLE "friendship" ADD CONSTRAINT "friendship_canonical_pair" CHECK ("userLowId" < "userHighId");

-- No self-directed links.
ALTER TABLE "like" ADD CONSTRAINT "like_not_self" CHECK ("senderId" <> "recipientId");
ALTER TABLE "pass" ADD CONSTRAINT "pass_not_self" CHECK ("actorId" <> "targetId");
ALTER TABLE "crush" ADD CONSTRAINT "crush_not_self" CHECK ("actorId" <> "targetId");
ALTER TABLE "block" ADD CONSTRAINT "block_not_self" CHECK ("actorId" <> "targetId");
ALTER TABLE "friend_request" ADD CONSTRAINT "friend_request_not_self" CHECK ("senderId" <> "recipientId");

-- A like targets exactly one photo or prompt answer while pending (targets may later be deleted).
ALTER TABLE "like" ADD CONSTRAINT "like_exactly_one_target" CHECK (
  "status" <> 'PENDING' OR (("targetPhotoId" IS NOT NULL)::int + ("targetPromptAnswerId" IS NOT NULL)::int = 1)
);
ALTER TABLE "like" ADD CONSTRAINT "like_comment_length" CHECK ("comment" IS NULL OR char_length("comment") <= 280);

-- At most one pending like / friend request per directed pair.
CREATE UNIQUE INDEX "like_one_pending_per_pair" ON "like" ("senderId", "recipientId") WHERE "status" = 'PENDING';
CREATE UNIQUE INDEX "friend_request_one_pending_per_pair" ON "friend_request" ("senderId", "recipientId") WHERE "status" = 'PENDING';

-- Hangout validity.
ALTER TABLE "hangout" ADD CONSTRAINT "hangout_valid_window" CHECK ("endsAt" > "startsAt");
ALTER TABLE "hangout" ADD CONSTRAINT "hangout_valid_capacity" CHECK ("capacity" BETWEEN 2 AND 50);

-- Mode preference sanity.
ALTER TABLE "mode_preference" ADD CONSTRAINT "mode_pref_age_range" CHECK ("ageMin" >= 18 AND "ageMax" >= "ageMin" AND "ageMax" <= 99);

-- Profile: adults only can ever be stored as ACTIVE is enforced in services; DOB must be plausible.
ALTER TABLE "profile" ADD CONSTRAINT "profile_dob_plausible" CHECK ("dob" > DATE '1900-01-01');

-- Messages: bounded size.
ALTER TABLE "message" ADD CONSTRAINT "message_body_length" CHECK (char_length("body") <= 4000);

-- Hotspot map coordinates within the custom SVG map.
ALTER TABLE "hotspot" ADD CONSTRAINT "hotspot_map_bounds" CHECK ("mapX" BETWEEN 0 AND 1000 AND "mapY" BETWEEN 0 AND 1000);

-- Discovery keyset index.
CREATE INDEX "profile_discovery" ON "profile" ("status", "lastActiveDay" DESC, "userId");
