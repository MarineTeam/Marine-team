-- CSV import: a batch per import, and a pointer from everything an import
-- can create back to it, so undoing removes exactly what was added.
-- Trimmed of prisma's offer to drop the hand-made trigram indexes.

-- CreateEnum
CREATE TYPE "ImportKind" AS ENUM ('PEOPLE', 'GIFTS', 'MEMBERSHIP');

-- AlterTable
ALTER TABLE "Gift" ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "Household" ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "MembershipEvent" ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "importBatchId" TEXT;

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "kind" "ImportKind" NOT NULL,
    "filename" TEXT,
    "rows" INTEGER NOT NULL,
    "created" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "byEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undoneAt" TIMESTAMP(3),
    "undoneByEmail" TEXT,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportBatch_createdAt_idx" ON "ImportBatch"("createdAt");

-- CreateIndex
CREATE INDEX "Gift_importBatchId_idx" ON "Gift"("importBatchId");

-- CreateIndex
CREATE INDEX "Household_importBatchId_idx" ON "Household"("importBatchId");

-- CreateIndex
CREATE INDEX "MembershipEvent_importBatchId_idx" ON "MembershipEvent"("importBatchId");

-- CreateIndex
CREATE INDEX "Person_importBatchId_idx" ON "Person"("importBatchId");
