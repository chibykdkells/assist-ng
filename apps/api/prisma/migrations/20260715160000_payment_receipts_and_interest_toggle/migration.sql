-- CreateEnum
CREATE TYPE "P2PPaymentMethod" AS ENUM ('WALLET', 'BANK_TRANSFER', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "P2PPaymentConfirmation" AS ENUM ('WITNESSED', 'PENDING', 'CONFIRMED', 'DISPUTED');

-- AlterTable
ALTER TABLE "P2PAgreement" ADD COLUMN     "interestEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "P2PRepayment" ADD COLUMN     "confirmation" "P2PPaymentConfirmation" NOT NULL DEFAULT 'WITNESSED',
ADD COLUMN     "confirmationToken" TEXT,
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "disputedAt" TIMESTAMP(3),
ADD COLUMN     "method" "P2PPaymentMethod" NOT NULL DEFAULT 'WALLET',
ADD COLUMN     "payerReference" TEXT,
ADD COLUMN     "receiptNumber" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "P2PRepayment_receiptNumber_key" ON "P2PRepayment"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "P2PRepayment_confirmationToken_key" ON "P2PRepayment"("confirmationToken");

-- CreateIndex
CREATE INDEX "P2PRepayment_confirmation_idx" ON "P2PRepayment"("confirmation");


-- Backfill: an existing loan that charges interest must keep charging it.
-- interestEnabled defaults to false, so without this every agreement already
-- carrying interest would render as "no interest" — the UI hides the amount
-- when the toggle is off, silently misstating terms both parties accepted.
UPDATE "P2PAgreement" SET "interestEnabled" = true WHERE "interestAmount" > 0;

-- Backfill: every pre-existing repayment moved through the Assist ledger, so
-- WITNESSED (the column default) is already right. They only lack a receipt
-- number — assign one so past payments can produce a receipt like new ones.
-- Numbering follows payment order to stay stable and quotable.
WITH numbered AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "paidAt", "id") AS seq
  FROM "P2PRepayment"
  WHERE "receiptNumber" IS NULL
)
UPDATE "P2PRepayment" r
SET "receiptNumber" = 'ASR-' || LPAD(numbered.seq::text, 6, '0')
FROM numbered
WHERE r."id" = numbered."id";
