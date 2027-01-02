-- CreateEnum
CREATE TYPE "MeetingPresence" AS ENUM ('PRESENT', 'APOLOGIES');

-- CreateEnum
CREATE TYPE "MotionKind" AS ENUM ('RESOLUTION', 'ELECTION');

-- CreateEnum
CREATE TYPE "MotionThreshold" AS ENUM ('SIMPLE', 'TWO_THIRDS');

-- CreateEnum
CREATE TYPE "MotionStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "Meeting" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "place" TEXT,
    "agenda" TEXT,
    "papers" JSONB,
    "rollDate" DATE NOT NULL,
    "quorumPercent" INTEGER NOT NULL DEFAULT 0,
    "quorumMinimum" INTEGER NOT NULL DEFAULT 0,
    "proxiesCount" BOOLEAN NOT NULL DEFAULT true,
    "maxProxies" INTEGER NOT NULL DEFAULT 2,
    "noticeDays" INTEGER NOT NULL DEFAULT 14,
    "noticeSentAt" TIMESTAMP(3),
    "minutes" TEXT,
    "minutesPublishedAt" TIMESTAMP(3),
    "createdByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingAttendance" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "status" "MeetingPresence" NOT NULL,
    "recordedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MeetingAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeetingProxy" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "grantorId" TEXT NOT NULL,
    "holderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeetingProxy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Motion" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "text" TEXT,
    "kind" "MotionKind" NOT NULL DEFAULT 'RESOLUTION',
    "candidates" TEXT[],
    "seats" INTEGER NOT NULL DEFAULT 1,
    "threshold" "MotionThreshold" NOT NULL DEFAULT 'SIMPLE',
    "status" "MotionStatus" NOT NULL DEFAULT 'DRAFT',
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "roomCounts" JSONB,
    "result" JSONB,

    CONSTRAINT "Motion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BallotCast" (
    "id" TEXT NOT NULL,
    "motionId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "byProxy" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BallotCast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MotionTally" (
    "motionId" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MotionTally_pkey" PRIMARY KEY ("motionId","answer")
);

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_slug_key" ON "Meeting"("slug");

-- CreateIndex
CREATE INDEX "Meeting_startsAt_idx" ON "Meeting"("startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingAttendance_meetingId_personId_key" ON "MeetingAttendance"("meetingId", "personId");

-- CreateIndex
CREATE INDEX "MeetingProxy_meetingId_holderId_idx" ON "MeetingProxy"("meetingId", "holderId");

-- CreateIndex
CREATE UNIQUE INDEX "MeetingProxy_meetingId_grantorId_key" ON "MeetingProxy"("meetingId", "grantorId");

-- CreateIndex
CREATE INDEX "Motion_meetingId_position_idx" ON "Motion"("meetingId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "BallotCast_motionId_personId_key" ON "BallotCast"("motionId", "personId");

-- AddForeignKey
ALTER TABLE "MeetingAttendance" ADD CONSTRAINT "MeetingAttendance_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingAttendance" ADD CONSTRAINT "MeetingAttendance_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingProxy" ADD CONSTRAINT "MeetingProxy_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingProxy" ADD CONSTRAINT "MeetingProxy_grantorId_fkey" FOREIGN KEY ("grantorId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeetingProxy" ADD CONSTRAINT "MeetingProxy_holderId_fkey" FOREIGN KEY ("holderId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Motion" ADD CONSTRAINT "Motion_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BallotCast" ADD CONSTRAINT "BallotCast_motionId_fkey" FOREIGN KEY ("motionId") REFERENCES "Motion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BallotCast" ADD CONSTRAINT "BallotCast_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MotionTally" ADD CONSTRAINT "MotionTally_motionId_fkey" FOREIGN KEY ("motionId") REFERENCES "Motion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

