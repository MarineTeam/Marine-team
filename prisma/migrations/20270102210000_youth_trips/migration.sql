-- CreateEnum
CREATE TYPE "TripPlaceStatus" AS ENUM ('PLACE', 'WAITING', 'WITHDRAWN');

-- AlterEnum
ALTER TYPE "RetentionKind" ADD VALUE 'TRIP_SIGNUPS';

-- CreateTable
CREATE TABLE "Trip" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "description" TEXT,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "departs" TEXT,
    "returns" TEXT,
    "venue" TEXT,
    "address" TEXT,
    "minAge" INTEGER,
    "maxAge" INTEGER,
    "places" INTEGER,
    "closesOn" DATE,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "price" INTEGER NOT NULL DEFAULT 0,
    "fundId" TEXT,
    "consentText" TEXT NOT NULL DEFAULT '',
    "ratio" INTEGER NOT NULL DEFAULT 8,
    "leadersRequire" "ClearanceKind"[] DEFAULT ARRAY['BACKGROUND_CHECK']::"ClearanceKind"[],
    "wipeAfterDays" INTEGER NOT NULL DEFAULT 14,
    "detailsWipedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripInstalment" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "dueOn" DATE NOT NULL,
    "amount" INTEGER NOT NULL,

    CONSTRAINT "TripInstalment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripLeader" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripLeader_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripSignup" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "parentId" TEXT,
    "parentName" TEXT NOT NULL,
    "parentEmail" TEXT NOT NULL,
    "parentPhone" TEXT,
    "personId" TEXT,
    "childName" TEXT NOT NULL,
    "dateOfBirth" DATE,
    "status" "TripPlaceStatus" NOT NULL DEFAULT 'PLACE',
    "amountDue" INTEGER NOT NULL,
    "medical" TEXT,
    "medication" TEXT,
    "allergies" TEXT,
    "dietary" TEXT,
    "doctor" TEXT,
    "contacts" JSONB,
    "photoConsent" BOOLEAN NOT NULL DEFAULT false,
    "consentText" TEXT NOT NULL,
    "consentBy" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "withdrawnAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripSignup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripPayment" (
    "id" TEXT NOT NULL,
    "signupId" TEXT,
    "tripId" TEXT,
    "tripTitle" TEXT NOT NULL,
    "childName" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "refunded" INTEGER NOT NULL DEFAULT 0,
    "refundedOn" DATE,
    "method" "GiftSource" NOT NULL,
    "paidOn" DATE NOT NULL,
    "note" TEXT,
    "externalId" TEXT,
    "paymentRef" TEXT,
    "recordedByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripHeadcount" (
    "id" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL,
    "takenByEmail" TEXT NOT NULL,
    "present" TEXT[],
    "expected" INTEGER NOT NULL,
    "missing" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripHeadcount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Trip_slug_key" ON "Trip"("slug");

-- CreateIndex
CREATE INDEX "Trip_published_startsOn_idx" ON "Trip"("published", "startsOn");

-- CreateIndex
CREATE INDEX "Trip_endsOn_idx" ON "Trip"("endsOn");

-- CreateIndex
CREATE INDEX "TripInstalment_tripId_dueOn_idx" ON "TripInstalment"("tripId", "dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "TripLeader_tripId_userId_key" ON "TripLeader"("tripId", "userId");

-- CreateIndex
CREATE INDEX "TripSignup_tripId_status_createdAt_idx" ON "TripSignup"("tripId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TripSignup_parentId_idx" ON "TripSignup"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "TripPayment_externalId_key" ON "TripPayment"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "TripPayment_paymentRef_key" ON "TripPayment"("paymentRef");

-- CreateIndex
CREATE INDEX "TripPayment_tripId_idx" ON "TripPayment"("tripId");

-- CreateIndex
CREATE INDEX "TripPayment_signupId_idx" ON "TripPayment"("signupId");

-- CreateIndex
CREATE INDEX "TripPayment_paidOn_idx" ON "TripPayment"("paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "TripHeadcount_clientId_key" ON "TripHeadcount"("clientId");

-- CreateIndex
CREATE INDEX "TripHeadcount_tripId_takenAt_idx" ON "TripHeadcount"("tripId", "takenAt");

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "GivingFund"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripInstalment" ADD CONSTRAINT "TripInstalment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripLeader" ADD CONSTRAINT "TripLeader_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripLeader" ADD CONSTRAINT "TripLeader_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSignup" ADD CONSTRAINT "TripSignup_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSignup" ADD CONSTRAINT "TripSignup_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripSignup" ADD CONSTRAINT "TripSignup_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPayment" ADD CONSTRAINT "TripPayment_signupId_fkey" FOREIGN KEY ("signupId") REFERENCES "TripSignup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripPayment" ADD CONSTRAINT "TripPayment_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripHeadcount" ADD CONSTRAINT "TripHeadcount_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

