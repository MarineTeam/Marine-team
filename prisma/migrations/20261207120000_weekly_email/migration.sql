-- The weekly email: "This week at …", assembled and sent on the chosen day.
--
-- A kind of broadcast rather than a mailer of its own, so it inherits the
-- frozen recipient list, the resumable send and the daily backstop. Generated
-- by `prisma migrate diff` and trimmed of its offer to drop the hand-made
-- trigram indexes, which stay.

-- CreateEnum
CREATE TYPE "BroadcastKind" AS ENUM ('MANUAL', 'WEEKLY');

-- AlterTable
ALTER TABLE "Broadcast" ADD COLUMN     "digest" JSONB,
ADD COLUMN     "kind" "BroadcastKind" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "weekOf" DATE;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailToken" TEXT,
ADD COLUMN     "weeklyEmail" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "WeeklyEmailSettings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "weekday" INTEGER NOT NULL DEFAULT 5,
    "intro" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyEmailSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Broadcast_kind_weekOf_key" ON "Broadcast"("kind", "weekOf");

-- CreateIndex
CREATE UNIQUE INDEX "User_emailToken_key" ON "User"("emailToken");
