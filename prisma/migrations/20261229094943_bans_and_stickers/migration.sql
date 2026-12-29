-- CreateEnum
CREATE TYPE "BanKind" AS ENUM ('ACCOUNT', 'EMAIL');

-- AlterTable
ALTER TABLE "like" ADD COLUMN     "sticker" TEXT,
ADD COLUMN     "stickerX" INTEGER,
ADD COLUMN     "stickerY" INTEGER;

-- CreateTable
CREATE TABLE "ban" (
    "id" TEXT NOT NULL,
    "kind" "BanKind" NOT NULL,
    "value" TEXT NOT NULL,
    "userId" TEXT,
    "reasonCode" TEXT NOT NULL,
    "notes" TEXT,
    "previousStatus" "ProfileStatus",
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liftedById" TEXT,
    "liftedAt" TIMESTAMP(3),

    CONSTRAINT "ban_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ban_kind_value_idx" ON "ban"("kind", "value");

-- CreateIndex
CREATE INDEX "ban_userId_idx" ON "ban"("userId");

-- One active ban per account or address; lifted bans stay as history.
CREATE UNIQUE INDEX "ban_active_unique" ON "ban"("kind", "value") WHERE "liftedAt" IS NULL;

-- Sticker placement is a percentage of the photo or answer it was stuck on.
ALTER TABLE "like" ADD CONSTRAINT "like_sticker_position_check"
  CHECK (("stickerX" IS NULL OR "stickerX" BETWEEN 0 AND 100) AND ("stickerY" IS NULL OR "stickerY" BETWEEN 0 AND 100));
