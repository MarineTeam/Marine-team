-- CreateEnum
CREATE TYPE "SermonDraftStatus" AS ENUM ('QUEUED', 'RUNNING', 'READY', 'FAILED');

-- CreateTable
CREATE TABLE "SermonDraft" (
    "id" TEXT NOT NULL,
    "videoId" TEXT NOT NULL,
    "status" "SermonDraftStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "transcriptHash" TEXT,
    "model" TEXT,
    "summary" TEXT,
    "chapters" JSONB,
    "questions" JSONB,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "requestedByEmail" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "appliedByEmail" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SermonDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SermonDraft_videoId_key" ON "SermonDraft"("videoId");

-- CreateIndex
CREATE INDEX "SermonDraft_status_requestedAt_idx" ON "SermonDraft"("status", "requestedAt");

-- AddForeignKey
ALTER TABLE "SermonDraft" ADD CONSTRAINT "SermonDraft_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;

