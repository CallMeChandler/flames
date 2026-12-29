-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'FRIEND_FREE';

-- A spot can be listed before anyone has placed it on the map.
ALTER TABLE "hotspot" ALTER COLUMN "mapX" DROP NOT NULL,
ALTER COLUMN "mapY" DROP NOT NULL;

-- "Free now" hangouts.
ALTER TABLE "hangout" ADD COLUMN     "quick" BOOLEAN NOT NULL DEFAULT false;
