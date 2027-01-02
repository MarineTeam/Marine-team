-- CreateEnum
CREATE TYPE "LiftMatchStatus" AS ENUM ('PROPOSED', 'AGREED', 'DECLINED', 'ENDED');

-- AlterTable
ALTER TABLE "SafeguardingSettings" ADD COLUMN     "liftsRequire" "ClearanceKind"[] DEFAULT ARRAY['BACKGROUND_CHECK']::"ClearanceKind"[];

-- CreateTable
CREATE TABLE "LiftArea" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LiftArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiftOffer" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "seats" INTEGER NOT NULL DEFAULT 3,
    "note" TEXT,
    "contact" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiftOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiftRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "passengers" INTEGER NOT NULL DEFAULT 1,
    "withChild" BOOLEAN NOT NULL DEFAULT false,
    "withAdultAtRisk" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "pickup" TEXT,
    "contact" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiftRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiftMatch" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" "LiftMatchStatus" NOT NULL DEFAULT 'PROPOSED',
    "askedBy" TEXT NOT NULL,
    "agreedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiftMatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiftArea_name_key" ON "LiftArea"("name");

-- CreateIndex
CREATE UNIQUE INDEX "LiftOffer_userId_key" ON "LiftOffer"("userId");

-- CreateIndex
CREATE INDEX "LiftOffer_areaId_active_idx" ON "LiftOffer"("areaId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "LiftRequest_userId_key" ON "LiftRequest"("userId");

-- CreateIndex
CREATE INDEX "LiftRequest_areaId_active_idx" ON "LiftRequest"("areaId", "active");

-- CreateIndex
CREATE INDEX "LiftMatch_requestId_idx" ON "LiftMatch"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "LiftMatch_offerId_requestId_key" ON "LiftMatch"("offerId", "requestId");

-- AddForeignKey
ALTER TABLE "LiftOffer" ADD CONSTRAINT "LiftOffer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftOffer" ADD CONSTRAINT "LiftOffer_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "LiftArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftRequest" ADD CONSTRAINT "LiftRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftRequest" ADD CONSTRAINT "LiftRequest_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "LiftArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftMatch" ADD CONSTRAINT "LiftMatch_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "LiftOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiftMatch" ADD CONSTRAINT "LiftMatch_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LiftRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

