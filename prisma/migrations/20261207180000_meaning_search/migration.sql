-- Search by meaning: a cache of answered questions, and a log of who searched
-- when (not what) for the rate limits.
--
-- Note: the *_trgm_idx DROP INDEX statements Prisma generated here were
-- removed. Those indexes are created by hand in 20260729230000 and are
-- invisible to the schema, so every diff proposes dropping them.

-- CreateTable
CREATE TABLE "MeaningSearch" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "moments" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeaningSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeaningSearchUse" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeaningSearchUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MeaningSearch_key_key" ON "MeaningSearch"("key");

-- CreateIndex
CREATE INDEX "MeaningSearch_createdAt_idx" ON "MeaningSearch"("createdAt");

-- CreateIndex
CREATE INDEX "MeaningSearchUse_userId_createdAt_idx" ON "MeaningSearchUse"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MeaningSearchUse_createdAt_idx" ON "MeaningSearchUse"("createdAt");

-- AddForeignKey
ALTER TABLE "MeaningSearchUse" ADD CONSTRAINT "MeaningSearchUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
