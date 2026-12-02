-- CreateEnum
CREATE TYPE "DoubleDateStatus" AS ENUM ('PROPOSED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DoubleDateRole" AS ENUM ('ORGANIZER', 'ORGANIZER_PARTNER', 'FRIEND', 'FRIEND_PARTNER');

-- CreateEnum
CREATE TYPE "DoubleDateResponse" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- AlterEnum
ALTER TYPE "ConversationKind" ADD VALUE 'DOUBLE_DATE';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'DOUBLE_DATE';

-- AlterTable
ALTER TABLE "conversation" ADD COLUMN     "doubleDateId" TEXT;

-- CreateTable
CREATE TABLE "double_date" (
    "id" TEXT NOT NULL,
    "organizerId" TEXT NOT NULL,
    "organizerMatchId" TEXT NOT NULL,
    "friendshipId" TEXT NOT NULL,
    "friendMatchId" TEXT,
    "hotspotId" TEXT,
    "note" TEXT,
    "status" "DoubleDateStatus" NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "double_date_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "double_date_participant" (
    "id" TEXT NOT NULL,
    "doubleDateId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "DoubleDateRole" NOT NULL,
    "response" "DoubleDateResponse" NOT NULL DEFAULT 'PENDING',
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "double_date_participant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "double_date_status_expiresAt_idx" ON "double_date"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "double_date_participant_userId_response_idx" ON "double_date_participant"("userId", "response");

-- CreateIndex
CREATE UNIQUE INDEX "double_date_participant_doubleDateId_userId_key" ON "double_date_participant"("doubleDateId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "double_date_participant_doubleDateId_role_key" ON "double_date_participant"("doubleDateId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_doubleDateId_key" ON "conversation"("doubleDateId");

-- AddForeignKey
ALTER TABLE "conversation" ADD CONSTRAINT "conversation_doubleDateId_fkey" FOREIGN KEY ("doubleDateId") REFERENCES "double_date"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "double_date" ADD CONSTRAINT "double_date_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "double_date_participant" ADD CONSTRAINT "double_date_participant_doubleDateId_fkey" FOREIGN KEY ("doubleDateId") REFERENCES "double_date"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "double_date_participant" ADD CONSTRAINT "double_date_participant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

