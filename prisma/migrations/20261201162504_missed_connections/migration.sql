-- CreateEnum
CREATE TYPE "MissedConnectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REMOVED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MissedConnectionReplyStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DISMISSED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'MISSED_CONNECTION';

-- AlterEnum
ALTER TYPE "ReportTargetType" ADD VALUE 'MISSED_CONNECTION';

-- CreateTable
CREATE TABLE "missed_connection" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "hangoutId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "MissedConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "missed_connection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "missed_connection_reply" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "responderId" TEXT NOT NULL,
    "status" "MissedConnectionReplyStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "missed_connection_reply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "missed_connection_status_createdAt_idx" ON "missed_connection"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "missed_connection_hangoutId_authorId_key" ON "missed_connection"("hangoutId", "authorId");

-- CreateIndex
CREATE UNIQUE INDEX "missed_connection_reply_postId_responderId_key" ON "missed_connection_reply"("postId", "responderId");

-- AddForeignKey
ALTER TABLE "missed_connection" ADD CONSTRAINT "missed_connection_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missed_connection" ADD CONSTRAINT "missed_connection_hangoutId_fkey" FOREIGN KEY ("hangoutId") REFERENCES "hangout"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missed_connection_reply" ADD CONSTRAINT "missed_connection_reply_postId_fkey" FOREIGN KEY ("postId") REFERENCES "missed_connection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "missed_connection_reply" ADD CONSTRAINT "missed_connection_reply_responderId_fkey" FOREIGN KEY ("responderId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

