-- CreateEnum
CREATE TYPE "TradeCreditAgreementStatus" AS ENUM ('PROPOSED', 'ACTIVE', 'DECLINED', 'CANCELLED', 'COMPLETED', 'DEFAULTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_PROPOSED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_REPAYMENT_MADE';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_AGREEMENT_DEFAULTED';

-- CreateTable
CREATE TABLE "TradeCreditAgreement" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "goodsDescription" TEXT NOT NULL,
    "creditAmount" DECIMAL(14,2) NOT NULL,
    "repaidTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" "TradeCreditAgreementStatus" NOT NULL DEFAULT 'PROPOSED',
    "proposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "defaultedAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TradeCreditAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TradeCreditRepayment" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "walletTransactionId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TradeCreditRepayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TradeCreditAgreement_supplierId_idx" ON "TradeCreditAgreement"("supplierId");

-- CreateIndex
CREATE INDEX "TradeCreditAgreement_buyerId_idx" ON "TradeCreditAgreement"("buyerId");

-- CreateIndex
CREATE INDEX "TradeCreditAgreement_status_idx" ON "TradeCreditAgreement"("status");

-- CreateIndex
CREATE UNIQUE INDEX "TradeCreditRepayment_idempotencyKey_key" ON "TradeCreditRepayment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "TradeCreditRepayment_agreementId_idx" ON "TradeCreditRepayment"("agreementId");

-- AddForeignKey
ALTER TABLE "TradeCreditAgreement" ADD CONSTRAINT "TradeCreditAgreement_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeCreditAgreement" ADD CONSTRAINT "TradeCreditAgreement_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TradeCreditRepayment" ADD CONSTRAINT "TradeCreditRepayment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "TradeCreditAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

