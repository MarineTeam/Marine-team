-- CreateEnum
CREATE TYPE "CareSituation" AS ENUM ('HOSPITAL', 'HOUSEBOUND', 'CARE_HOME', 'BEREAVED', 'ILLNESS', 'OTHER');

-- AlterEnum
ALTER TYPE "RetentionKind" ADD VALUE 'PASTORAL_CARE';

-- CreateTable
CREATE TABLE "CareCase" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "situation" "CareSituation" NOT NULL,
    "startedOn" DATE NOT NULL,
    "whereToVisit" TEXT,
    "forVisitors" TEXT,
    "visitEveryDays" INTEGER NOT NULL DEFAULT 14,
    "communionEveryDays" INTEGER,
    "bereavementOn" DATE,
    "closedAt" TIMESTAMP(3),
    "remindedForDue" DATE,
    "milestonesSent" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "openedByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CareCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CareVisitor" (
    "caseId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "CareVisitor_pkey" PRIMARY KEY ("caseId","userId")
);

-- CreateTable
CREATE TABLE "CareVisit" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "visitorId" TEXT,
    "visitorName" TEXT NOT NULL,
    "visitedOn" DATE NOT NULL,
    "communion" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CareVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CareNote" (
    "id" TEXT NOT NULL,
    "caseId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorEmail" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "fromVisit" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CareNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CareCase_personId_idx" ON "CareCase"("personId");

-- CreateIndex
CREATE INDEX "CareCase_closedAt_idx" ON "CareCase"("closedAt");

-- CreateIndex
CREATE INDEX "CareVisitor_userId_idx" ON "CareVisitor"("userId");

-- CreateIndex
CREATE INDEX "CareVisit_caseId_visitedOn_idx" ON "CareVisit"("caseId", "visitedOn");

-- CreateIndex
CREATE INDEX "CareNote_caseId_createdAt_idx" ON "CareNote"("caseId", "createdAt");

-- AddForeignKey
ALTER TABLE "CareCase" ADD CONSTRAINT "CareCase_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareVisitor" ADD CONSTRAINT "CareVisitor_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "CareCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareVisitor" ADD CONSTRAINT "CareVisitor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareVisit" ADD CONSTRAINT "CareVisit_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "CareCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareVisit" ADD CONSTRAINT "CareVisit_visitorId_fkey" FOREIGN KEY ("visitorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CareNote" ADD CONSTRAINT "CareNote_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "CareCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

