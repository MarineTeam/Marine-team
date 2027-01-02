-- CreateEnum
CREATE TYPE "OccasionKind" AS ENUM ('BAPTISM', 'WEDDING', 'FUNERAL');

-- CreateEnum
CREATE TYPE "OccasionStatus" AS ENUM ('ENQUIRY', 'BOOKED', 'DONE', 'DECLINED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "Occasion" (
    "id" TEXT NOT NULL,
    "kind" "OccasionKind" NOT NULL,
    "status" "OccasionStatus" NOT NULL DEFAULT 'ENQUIRY',
    "enquirerId" TEXT,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "names" TEXT NOT NULL,
    "preferredDates" TEXT,
    "message" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "ministerId" TEXT,
    "place" TEXT,
    "bookingId" TEXT,
    "notes" TEXT,
    "closedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Occasion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OccasionSession" (
    "id" TEXT NOT NULL,
    "occasionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OccasionSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OccasionFee" (
    "id" TEXT NOT NULL,
    "occasionId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "fundId" TEXT,
    "paidOn" DATE,
    "method" "GiftSource",
    "recordedByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OccasionFee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegisterEntry" (
    "id" TEXT NOT NULL,
    "kind" "OccasionKind" NOT NULL,
    "number" INTEGER NOT NULL,
    "occasionId" TEXT,
    "on" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "officiant" TEXT NOT NULL,
    "recordedByEmail" TEXT NOT NULL,
    "recordedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegisterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegisterNote" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "byEmail" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RegisterNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RegisterSettings" (
    "kind" "OccasionKind" NOT NULL,
    "nextNumber" INTEGER NOT NULL DEFAULT 1,
    "updatedByEmail" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegisterSettings_pkey" PRIMARY KEY ("kind")
);

-- CreateIndex
CREATE UNIQUE INDEX "Occasion_bookingId_key" ON "Occasion"("bookingId");

-- CreateIndex
CREATE INDEX "Occasion_status_startsAt_idx" ON "Occasion"("status", "startsAt");

-- CreateIndex
CREATE INDEX "Occasion_contactEmail_idx" ON "Occasion"("contactEmail");

-- CreateIndex
CREATE INDEX "OccasionSession_occasionId_startsAt_idx" ON "OccasionSession"("occasionId", "startsAt");

-- CreateIndex
CREATE INDEX "OccasionFee_paidOn_idx" ON "OccasionFee"("paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "RegisterEntry_occasionId_key" ON "RegisterEntry"("occasionId");

-- CreateIndex
CREATE UNIQUE INDEX "RegisterEntry_kind_number_key" ON "RegisterEntry"("kind", "number");

-- CreateIndex
CREATE INDEX "RegisterNote_entryId_idx" ON "RegisterNote"("entryId");

-- AddForeignKey
ALTER TABLE "Occasion" ADD CONSTRAINT "Occasion_enquirerId_fkey" FOREIGN KEY ("enquirerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occasion" ADD CONSTRAINT "Occasion_ministerId_fkey" FOREIGN KEY ("ministerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occasion" ADD CONSTRAINT "Occasion_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "ResourceBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OccasionSession" ADD CONSTRAINT "OccasionSession_occasionId_fkey" FOREIGN KEY ("occasionId") REFERENCES "Occasion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OccasionFee" ADD CONSTRAINT "OccasionFee_occasionId_fkey" FOREIGN KEY ("occasionId") REFERENCES "Occasion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OccasionFee" ADD CONSTRAINT "OccasionFee_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "GivingFund"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegisterEntry" ADD CONSTRAINT "RegisterEntry_occasionId_fkey" FOREIGN KEY ("occasionId") REFERENCES "Occasion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegisterNote" ADD CONSTRAINT "RegisterNote_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "RegisterEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

