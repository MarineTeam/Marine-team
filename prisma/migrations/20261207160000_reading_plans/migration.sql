-- Reading plans: numbered days of passages, who is reading which, and which
-- days they've read.

-- CreateTable
CREATE TABLE "ReadingPlan" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "startsOn" DATE,
    "version" TEXT DEFAULT 'NIVUK',
    "seriesId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReadingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingPlanDay" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "passages" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "ReadingPlanDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingPlanEnrolment" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startedOn" DATE NOT NULL,
    "reminders" BOOLEAN NOT NULL DEFAULT true,
    "remindedOn" DATE,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingPlanEnrolment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingPlanDone" (
    "enrolmentId" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReadingPlanDone_pkey" PRIMARY KEY ("enrolmentId","day")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReadingPlan_slug_key" ON "ReadingPlan"("slug");

-- CreateIndex
CREATE INDEX "ReadingPlan_published_idx" ON "ReadingPlan"("published");

-- CreateIndex
CREATE INDEX "ReadingPlan_seriesId_idx" ON "ReadingPlan"("seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingPlanDay_planId_day_key" ON "ReadingPlanDay"("planId", "day");

-- CreateIndex
CREATE INDEX "ReadingPlanEnrolment_userId_idx" ON "ReadingPlanEnrolment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ReadingPlanEnrolment_planId_userId_key" ON "ReadingPlanEnrolment"("planId", "userId");

-- AddForeignKey
ALTER TABLE "ReadingPlan" ADD CONSTRAINT "ReadingPlan_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "Series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingPlanDay" ADD CONSTRAINT "ReadingPlanDay_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ReadingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingPlanEnrolment" ADD CONSTRAINT "ReadingPlanEnrolment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ReadingPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingPlanEnrolment" ADD CONSTRAINT "ReadingPlanEnrolment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingPlanDone" ADD CONSTRAINT "ReadingPlanDone_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "ReadingPlanEnrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

