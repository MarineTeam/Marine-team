-- CreateEnum
CREATE TYPE "SignupKind" AS ENUM ('SHEET', 'MEAL_TRAIN');

-- CreateTable
CREATE TABLE "SignupSheet" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "kind" "SignupKind" NOT NULL DEFAULT 'SHEET',
    "householdId" TEXT,
    "deliveryDetails" TEXT,
    "dietaryNotes" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "closesAt" TIMESTAMP(3),
    "followUpId" TEXT,
    "createdByEmail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignupSheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignupSlot" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "on" DATE,
    "places" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SignupSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SignupEntry" (
    "id" TEXT NOT NULL,
    "slotId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "note" TEXT,
    "remindedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignupEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SignupSheet_slug_key" ON "SignupSheet"("slug");

-- CreateIndex
CREATE INDEX "SignupSheet_published_createdAt_idx" ON "SignupSheet"("published", "createdAt");

-- CreateIndex
CREATE INDEX "SignupSheet_householdId_idx" ON "SignupSheet"("householdId");

-- CreateIndex
CREATE INDEX "SignupSheet_followUpId_idx" ON "SignupSheet"("followUpId");

-- CreateIndex
CREATE INDEX "SignupSlot_sheetId_position_idx" ON "SignupSlot"("sheetId", "position");

-- CreateIndex
CREATE INDEX "SignupSlot_on_idx" ON "SignupSlot"("on");

-- CreateIndex
CREATE INDEX "SignupEntry_userId_idx" ON "SignupEntry"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SignupEntry_slotId_userId_key" ON "SignupEntry"("slotId", "userId");

-- AddForeignKey
ALTER TABLE "SignupSheet" ADD CONSTRAINT "SignupSheet_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupSheet" ADD CONSTRAINT "SignupSheet_followUpId_fkey" FOREIGN KEY ("followUpId") REFERENCES "FollowUp"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupSlot" ADD CONSTRAINT "SignupSlot_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "SignupSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupEntry" ADD CONSTRAINT "SignupEntry_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "SignupSlot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupEntry" ADD CONSTRAINT "SignupEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

