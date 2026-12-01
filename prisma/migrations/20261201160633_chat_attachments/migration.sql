-- AlterEnum
ALTER TYPE "MessageType" ADD VALUE 'GIF';

-- AlterTable
ALTER TABLE "attachment" ADD COLUMN     "conversationId" TEXT,
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "width" INTEGER;

-- AlterTable
ALTER TABLE "message" ADD COLUMN     "gifId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "attachment_messageId_key" ON "attachment"("messageId");

-- CreateIndex
CREATE INDEX "attachment_conversationId_uploaderId_idx" ON "attachment"("conversationId", "uploaderId");

-- CreateIndex
CREATE INDEX "attachment_scanStatus_createdAt_idx" ON "attachment"("scanStatus", "createdAt");

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

