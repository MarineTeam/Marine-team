-- AlterTable
ALTER TABLE "Household" ADD COLUMN     "checkinCode" TEXT;

-- CreateTable
CREATE TABLE "CheckinKiosk" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "labelStock" TEXT NOT NULL DEFAULT 'dymo-30256',
    "setupCodeHash" TEXT,
    "setupExpiresAt" TIMESTAMP(3),
    "tokenHash" TEXT,
    "linkedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "windowCount" INTEGER NOT NULL DEFAULT 0,
    "revokedAt" TIMESTAMP(3),
    "createdByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CheckinKiosk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CheckinKiosk_setupCodeHash_key" ON "CheckinKiosk"("setupCodeHash");

-- CreateIndex
CREATE UNIQUE INDEX "CheckinKiosk_tokenHash_key" ON "CheckinKiosk"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Household_checkinCode_key" ON "Household"("checkinCode");

