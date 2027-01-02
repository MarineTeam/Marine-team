-- CreateEnum
CREATE TYPE "CheckinCallReason" AS ENUM ('COME', 'UPSET', 'CHANGING', 'UNWELL', 'HURT');

-- CreateTable
CREATE TABLE "CheckinCall" (
    "id" TEXT NOT NULL,
    "recordId" TEXT NOT NULL,
    "reason" "CheckinCallReason" NOT NULL,
    "sentByEmail" TEXT NOT NULL,
    "sends" INTEGER NOT NULL DEFAULT 1,
    "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reached" JSONB NOT NULL,
    "answeredAt" TIMESTAMP(3),
    "answeredBy" TEXT,
    "clearedAt" TIMESTAMP(3),
    "clearedByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckinCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CheckinCall_recordId_clearedAt_idx" ON "CheckinCall"("recordId", "clearedAt");

-- CreateIndex
CREATE INDEX "CheckinCall_createdAt_idx" ON "CheckinCall"("createdAt");

-- AddForeignKey
ALTER TABLE "CheckinCall" ADD CONSTRAINT "CheckinCall_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "CheckinRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

