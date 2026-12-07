-- Paid events: a price per place, places held while somebody pays, and the
-- payments themselves — kept apart from gifts, and kept when the event or the
-- sign-up is deleted. Also the payment reference on gifts, without which a
-- refund was never matched to the gift it refunded.
--
-- The new enum value isn't used in this migration, so adding it inside the
-- migration's transaction is safe on every supported Postgres.

-- AlterEnum
ALTER TYPE "RegistrationStatus" ADD VALUE 'HELD';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "price" INTEGER;

-- AlterTable
ALTER TABLE "EventRegistration" ADD COLUMN     "amountDue" INTEGER,
ADD COLUMN     "checkoutId" TEXT,
ADD COLUMN     "heldUntil" TIMESTAMP(3),
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "payToken" TEXT;

-- AlterTable
ALTER TABLE "Gift" ADD COLUMN     "paymentRef" TEXT;

-- CreateTable
CREATE TABLE "TicketPayment" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT,
    "eventId" TEXT,
    "eventTitle" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "refunded" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'GBP',
    "externalId" TEXT NOT NULL,
    "paymentRef" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TicketPayment_externalId_key" ON "TicketPayment"("externalId");

-- CreateIndex
CREATE UNIQUE INDEX "TicketPayment_paymentRef_key" ON "TicketPayment"("paymentRef");

-- CreateIndex
CREATE INDEX "TicketPayment_eventId_idx" ON "TicketPayment"("eventId");

-- CreateIndex
CREATE INDEX "TicketPayment_registrationId_idx" ON "TicketPayment"("registrationId");

-- CreateIndex
CREATE UNIQUE INDEX "EventRegistration_payToken_key" ON "EventRegistration"("payToken");

-- CreateIndex
CREATE INDEX "EventRegistration_status_heldUntil_idx" ON "EventRegistration"("status", "heldUntil");

-- CreateIndex
CREATE UNIQUE INDEX "Gift_paymentRef_key" ON "Gift"("paymentRef");

-- AddForeignKey
ALTER TABLE "TicketPayment" ADD CONSTRAINT "TicketPayment_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "EventRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketPayment" ADD CONSTRAINT "TicketPayment_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

