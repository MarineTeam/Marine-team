-- Data retention: how long each kind of record is kept, and a log of what
-- was deleted. No rule means keep, so this deletes nothing by itself.
-- Trimmed of prisma's offer to drop the hand-made trigram indexes.

-- CreateEnum
CREATE TYPE "RetentionKind" AS ENUM ('PRAYER_REQUESTS', 'FORM_SUBMISSIONS', 'EVENT_REGISTRATIONS', 'GROUP_MESSAGES', 'LIVE_CHAT', 'TEXT_MESSAGES', 'ANNOUNCEMENT_DELIVERIES', 'INBOX', 'FEEDBACK', 'FOLLOW_UPS');

-- CreateTable
CREATE TABLE "RetentionRule" (
    "kind" "RetentionKind" NOT NULL,
    "months" INTEGER,
    "updatedByEmail" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetentionRule_pkey" PRIMARY KEY ("kind")
);

-- CreateTable
CREATE TABLE "RetentionRun" (
    "id" TEXT NOT NULL,
    "kind" "RetentionKind" NOT NULL,
    "cutoff" TIMESTAMP(3) NOT NULL,
    "deleted" INTEGER NOT NULL,
    "byEmail" TEXT,
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetentionRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RetentionRun_ranAt_idx" ON "RetentionRun"("ranAt");
