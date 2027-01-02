-- CreateEnum
CREATE TYPE "HireStatus" AS ENUM ('ENQUIRY', 'CONFIRMED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DepositState" AS ENUM ('NONE', 'HELD', 'RETURNED', 'KEPT');

-- AlterEnum
ALTER TYPE "RetentionKind" ADD VALUE 'HIRE_ENQUIRIES';

-- CreateTable
CREATE TABLE "HireRoom" (
    "resourceId" TEXT NOT NULL,
    "hourlyRate" INTEGER NOT NULL,
    "communityRate" INTEGER NOT NULL,
    "deposit" INTEGER NOT NULL DEFAULT 0,
    "blurb" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HireRoom_pkey" PRIMARY KEY ("resourceId")
);

-- CreateTable
CREATE TABLE "Hirer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "community" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hirer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hire" (
    "id" TEXT NOT NULL,
    "status" "HireStatus" NOT NULL DEFAULT 'ENQUIRY',
    "hirerId" TEXT,
    "organisation" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT,
    "claimsCommunity" BOOLEAN NOT NULL DEFAULT false,
    "purpose" TEXT NOT NULL,
    "expected" INTEGER,
    "message" TEXT,
    "agreedTermsAt" TIMESTAMP(3) NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'Europe/London',
    "resourceId" TEXT NOT NULL,
    "rate" INTEGER,
    "deposit" INTEGER NOT NULL DEFAULT 0,
    "depositState" "DepositState" NOT NULL DEFAULT 'NONE',
    "depositPaidOn" DATE,
    "depositSettledOn" DATE,
    "depositNote" TEXT,
    "fundId" TEXT,
    "invoiceNumber" INTEGER,
    "invoiceAmount" INTEGER,
    "invoicedOn" DATE,
    "paidOn" DATE,
    "method" "GiftSource",
    "closedReason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hire_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HireSession" (
    "id" TEXT NOT NULL,
    "hireId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "bookingId" TEXT,

    CONSTRAINT "HireSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HireKey" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "hirerId" TEXT,
    "holderName" TEXT,
    "since" DATE,
    "notes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HireKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HireSettings" (
    "id" TEXT NOT NULL DEFAULT 'hire',
    "agreement" TEXT NOT NULL DEFAULT '',
    "paymentDetails" TEXT,
    "nextInvoiceNumber" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HireSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Hirer_contactEmail_idx" ON "Hirer"("contactEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Hire_invoiceNumber_key" ON "Hire"("invoiceNumber");

-- CreateIndex
CREATE INDEX "Hire_status_createdAt_idx" ON "Hire"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Hire_contactEmail_createdAt_idx" ON "Hire"("contactEmail", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "HireSession_bookingId_key" ON "HireSession"("bookingId");

-- CreateIndex
CREATE INDEX "HireSession_hireId_startsAt_idx" ON "HireSession"("hireId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "HireKey_label_key" ON "HireKey"("label");

-- AddForeignKey
ALTER TABLE "HireRoom" ADD CONSTRAINT "HireRoom_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hire" ADD CONSTRAINT "Hire_hirerId_fkey" FOREIGN KEY ("hirerId") REFERENCES "Hirer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hire" ADD CONSTRAINT "Hire_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hire" ADD CONSTRAINT "Hire_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "GivingFund"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HireSession" ADD CONSTRAINT "HireSession_hireId_fkey" FOREIGN KEY ("hireId") REFERENCES "Hire"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HireSession" ADD CONSTRAINT "HireSession_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "ResourceBooking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HireKey" ADD CONSTRAINT "HireKey_hirerId_fkey" FOREIGN KEY ("hirerId") REFERENCES "Hirer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

