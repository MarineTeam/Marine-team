-- CreateEnum
CREATE TYPE "ConcernAbout" AS ENUM ('CHILD', 'ADULT', 'UNSURE');

-- CreateEnum
CREATE TYPE "ConcernStatus" AS ENUM ('OPEN', 'REFERRED', 'MONITORING', 'CLOSED');

-- CreateEnum
CREATE TYPE "ConcernEntryKind" AS ENUM ('NOTE', 'ACTION', 'CONTACT', 'REFERRAL', 'DECISION', 'REPORTER', 'SYSTEM');

-- AlterTable
ALTER TABLE "SafeguardingSettings" ADD COLUMN     "concernsOutsideContact" TEXT;

-- CreateTable
CREATE TABLE "SafeguardingLead" (
    "userId" TEXT NOT NULL,
    "deputy" BOOLEAN NOT NULL DEFAULT false,
    "addedByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SafeguardingLead_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "SafeguardingConcern" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "reporterId" TEXT,
    "reporterName" TEXT NOT NULL,
    "reporterContact" TEXT,
    "about" "ConcernAbout" NOT NULL,
    "subjectName" TEXT,
    "aboutWorker" BOOLEAN NOT NULL DEFAULT false,
    "immediateDanger" BOOLEAN NOT NULL DEFAULT false,
    "happenedOn" DATE,
    "place" TEXT,
    "account" TEXT NOT NULL,
    "othersAware" TEXT,
    "status" "ConcernStatus" NOT NULL DEFAULT 'OPEN',
    "acknowledgedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "keepUntil" DATE,
    "lastChasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SafeguardingConcern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConcernAccess" (
    "concernId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "excluded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConcernAccess_pkey" PRIMARY KEY ("concernId","userId")
);

-- CreateTable
CREATE TABLE "ConcernEntry" (
    "id" TEXT NOT NULL,
    "concernId" TEXT NOT NULL,
    "kind" "ConcernEntryKind" NOT NULL,
    "body" TEXT NOT NULL,
    "referredTo" TEXT,
    "authorEmail" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConcernEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConcernView" (
    "id" TEXT NOT NULL,
    "concernId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConcernView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SafeguardingConcern_reference_key" ON "SafeguardingConcern"("reference");

-- CreateIndex
CREATE INDEX "SafeguardingConcern_status_idx" ON "SafeguardingConcern"("status");

-- CreateIndex
CREATE INDEX "SafeguardingConcern_reporterId_idx" ON "SafeguardingConcern"("reporterId");

-- CreateIndex
CREATE INDEX "ConcernAccess_userId_idx" ON "ConcernAccess"("userId");

-- CreateIndex
CREATE INDEX "ConcernEntry_concernId_createdAt_idx" ON "ConcernEntry"("concernId", "createdAt");

-- CreateIndex
CREATE INDEX "ConcernView_concernId_at_idx" ON "ConcernView"("concernId", "at");

-- AddForeignKey
ALTER TABLE "SafeguardingLead" ADD CONSTRAINT "SafeguardingLead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SafeguardingConcern" ADD CONSTRAINT "SafeguardingConcern_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConcernAccess" ADD CONSTRAINT "ConcernAccess_concernId_fkey" FOREIGN KEY ("concernId") REFERENCES "SafeguardingConcern"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConcernAccess" ADD CONSTRAINT "ConcernAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConcernEntry" ADD CONSTRAINT "ConcernEntry_concernId_fkey" FOREIGN KEY ("concernId") REFERENCES "SafeguardingConcern"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConcernView" ADD CONSTRAINT "ConcernView_concernId_fkey" FOREIGN KEY ("concernId") REFERENCES "SafeguardingConcern"("id") ON DELETE CASCADE ON UPDATE CASCADE;

