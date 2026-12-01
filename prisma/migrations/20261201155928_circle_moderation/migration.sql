-- AlterEnum
ALTER TYPE "ReportTargetType" ADD VALUE 'CIRCLE';

-- AlterTable
ALTER TABLE "circle" ADD COLUMN     "removedAt" TIMESTAMP(3);
