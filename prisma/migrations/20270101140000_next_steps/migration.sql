-- CreateEnum
CREATE TYPE "NextStepCheck" AS ENUM ('MANUAL', 'ACCOUNT', 'EVENT', 'GROUP', 'SERVING', 'MEMBER');

-- AlterEnum
ALTER TYPE "FollowUpSource" ADD VALUE 'NEXT_STEP';

-- CreateTable
CREATE TABLE "NextStep" (
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "detail" TEXT,
    "check" "NextStepCheck" NOT NULL DEFAULT 'MANUAL',
    "eventId" TEXT,
    "nudgeAfterDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NextStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Newcomer" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "startedOn" DATE NOT NULL,
    "cameBy" TEXT,
    "guideId" TEXT,
    "finishedOn" DATE,
    "stoppedOn" DATE,
    "stoppedWhy" TEXT,
    "createdByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Newcomer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NextStepDone" (
    "newcomerId" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "doneOn" DATE NOT NULL,
    "by" TEXT NOT NULL,

    CONSTRAINT "NextStepDone_pkey" PRIMARY KEY ("newcomerId","stepId")
);

-- CreateIndex
CREATE INDEX "NextStep_position_idx" ON "NextStep"("position");

-- CreateIndex
CREATE UNIQUE INDEX "Newcomer_personId_key" ON "Newcomer"("personId");

-- CreateIndex
CREATE INDEX "Newcomer_startedOn_idx" ON "Newcomer"("startedOn");

-- CreateIndex
CREATE INDEX "Newcomer_guideId_idx" ON "Newcomer"("guideId");

-- CreateIndex
CREATE INDEX "NextStepDone_stepId_idx" ON "NextStepDone"("stepId");

-- AddForeignKey
ALTER TABLE "NextStep" ADD CONSTRAINT "NextStep_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Newcomer" ADD CONSTRAINT "Newcomer_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Newcomer" ADD CONSTRAINT "Newcomer_guideId_fkey" FOREIGN KEY ("guideId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextStepDone" ADD CONSTRAINT "NextStepDone_newcomerId_fkey" FOREIGN KEY ("newcomerId") REFERENCES "Newcomer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextStepDone" ADD CONSTRAINT "NextStepDone_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "NextStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

