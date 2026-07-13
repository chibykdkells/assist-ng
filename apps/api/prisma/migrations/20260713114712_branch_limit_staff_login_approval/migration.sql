-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'BUSINESS_BRANCH_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'BUSINESS_STAFF_DEACTIVATED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_APPROVAL_GRANTED';
ALTER TYPE "AuditAction" ADD VALUE 'TRADE_CREDIT_APPROVAL_REJECTED';

-- AlterTable
ALTER TABLE "BusinessBranch" ADD COLUMN     "creditLimit" DECIMAL(14,2);

-- AlterTable
ALTER TABLE "BusinessStaff" ADD COLUMN     "contactPhone" TEXT;

-- AlterTable
ALTER TABLE "TradeCreditAgreement" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "pendingApproval" BOOLEAN NOT NULL DEFAULT false;
