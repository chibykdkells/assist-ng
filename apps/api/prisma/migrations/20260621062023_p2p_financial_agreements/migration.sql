-- CreateEnum
CREATE TYPE "P2PAgreementStatus" AS ENUM ('PROPOSED', 'ACTIVE', 'DECLINED', 'CANCELLED', 'COMPLETED', 'DEFAULTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_PROPOSED';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_REPAYMENT_MADE';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_COMPLETED';
ALTER TYPE "AuditAction" ADD VALUE 'P2P_AGREEMENT_DEFAULTED';

-- CreateTable
CREATE TABLE "P2PAgreement" (
    "id" TEXT NOT NULL,
    "lenderId" TEXT NOT NULL,
    "borrowerId" TEXT NOT NULL,
    "principalAmount" DECIMAL(14,2) NOT NULL,
    "interestAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalRepayable" DECIMAL(14,2) NOT NULL,
    "repaidTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "purpose" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "status" "P2PAgreementStatus" NOT NULL DEFAULT 'PROPOSED',
    "disbursementTransactionId" TEXT,
    "proposedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "defaultedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "P2PAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "P2PRepayment" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "walletTransactionId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "P2PRepayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "P2PAgreement_lenderId_idx" ON "P2PAgreement"("lenderId");

-- CreateIndex
CREATE INDEX "P2PAgreement_borrowerId_idx" ON "P2PAgreement"("borrowerId");

-- CreateIndex
CREATE INDEX "P2PAgreement_status_idx" ON "P2PAgreement"("status");

-- CreateIndex
CREATE UNIQUE INDEX "P2PRepayment_idempotencyKey_key" ON "P2PRepayment"("idempotencyKey");

-- CreateIndex
CREATE INDEX "P2PRepayment_agreementId_idx" ON "P2PRepayment"("agreementId");

-- AddForeignKey
ALTER TABLE "P2PAgreement" ADD CONSTRAINT "P2PAgreement_lenderId_fkey" FOREIGN KEY ("lenderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "P2PAgreement" ADD CONSTRAINT "P2PAgreement_borrowerId_fkey" FOREIGN KEY ("borrowerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "P2PRepayment" ADD CONSTRAINT "P2PRepayment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "P2PAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

