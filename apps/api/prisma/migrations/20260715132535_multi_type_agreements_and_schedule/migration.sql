-- CreateEnum
CREATE TYPE "P2PAgreementType" AS ENUM ('LENDING', 'RENT', 'SERVICE', 'INSTALLMENT', 'SALARY_ADVANCE');

-- CreateEnum
CREATE TYPE "P2PScheduleFrequency" AS ENUM ('ONE_OFF', 'MONTHLY', 'QUARTERLY', 'ANNUAL');

-- CreateEnum
CREATE TYPE "P2PScheduleStatus" AS ENUM ('DUE', 'PAID', 'LATE', 'MISSED');

-- AlterTable
ALTER TABLE "P2PAgreement" ADD COLUMN     "agreementType" "P2PAgreementType" NOT NULL DEFAULT 'LENDING',
ADD COLUMN     "depositAmount" DECIMAL(14,2),
ADD COLUMN     "periodCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "scheduleFrequency" "P2PScheduleFrequency" NOT NULL DEFAULT 'ONE_OFF',
ADD COLUMN     "startAt" TIMESTAMP(3),
ADD COLUMN     "subjectReference" TEXT;

-- AlterTable
ALTER TABLE "P2PRepayment" ADD COLUMN     "periodId" TEXT;

-- CreateTable
CREATE TABLE "P2PSchedulePeriod" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "amountDue" DECIMAL(14,2) NOT NULL,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" "P2PScheduleStatus" NOT NULL DEFAULT 'DUE',
    "paidAt" TIMESTAMP(3),
    "settledOnTime" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2PSchedulePeriod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "P2PSchedulePeriod_agreementId_idx" ON "P2PSchedulePeriod"("agreementId");

-- CreateIndex
CREATE INDEX "P2PSchedulePeriod_status_dueAt_idx" ON "P2PSchedulePeriod"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "P2PSchedulePeriod_agreementId_sequence_key" ON "P2PSchedulePeriod"("agreementId", "sequence");

-- CreateIndex
CREATE INDEX "P2PAgreement_agreementType_idx" ON "P2PAgreement"("agreementType");

-- CreateIndex
CREATE INDEX "P2PRepayment_periodId_idx" ON "P2PRepayment"("periodId");

-- AddForeignKey
ALTER TABLE "P2PSchedulePeriod" ADD CONSTRAINT "P2PSchedulePeriod_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "P2PAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: give every pre-existing agreement the single ONE_OFF period it
-- implicitly always had. Repayments are now settled against the schedule, so
-- without this an existing loan would have nothing to settle — its repayments
-- would post to the wallet but earn the borrower no trust-score event at all.
-- Every legacy row is a loan (agreementType defaults to LENDING).
INSERT INTO "P2PSchedulePeriod" (
    "id", "agreementId", "sequence", "amountDue", "amountPaid",
    "dueAt", "periodStart", "periodEnd", "status", "paidAt", "settledOnTime",
    "createdAt", "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    a."id",
    1,
    a."totalRepayable",
    a."repaidTotal",
    a."dueAt",
    a."proposedAt",
    a."dueAt",
    CASE
        WHEN a."status" = 'COMPLETED' AND a."completedAt" <= a."dueAt" THEN 'PAID'::"P2PScheduleStatus"
        WHEN a."status" = 'COMPLETED' THEN 'LATE'::"P2PScheduleStatus"
        WHEN a."status" = 'DEFAULTED' THEN 'MISSED'::"P2PScheduleStatus"
        WHEN a."status" = 'ACTIVE' AND a."dueAt" < NOW() THEN 'LATE'::"P2PScheduleStatus"
        ELSE 'DUE'::"P2PScheduleStatus"
    END,
    a."completedAt",
    -- Only a settled period gets a frozen verdict; an open one has yet to earn it.
    CASE
        WHEN a."status" = 'COMPLETED' THEN (a."completedAt" <= a."dueAt")
        ELSE NULL
    END,
    NOW(),
    NOW()
FROM "P2PAgreement" a;
