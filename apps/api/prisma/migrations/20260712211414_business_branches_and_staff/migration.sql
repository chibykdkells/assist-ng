-- CreateEnum
CREATE TYPE "BusinessStaffRole" AS ENUM ('MANAGER', 'CASHIER');

-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'BUSINESS_STAFF';

-- AlterTable
ALTER TABLE "BusinessCatalogItem" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "BusinessCustomer" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "BusinessDocument" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "TradeCreditAgreement" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "BusinessBranch" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessBranch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessStaff" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "role" "BusinessStaffRole" NOT NULL DEFAULT 'CASHIER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessStaff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessBranch_ownerId_idx" ON "BusinessBranch"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessStaff_userId_key" ON "BusinessStaff"("userId");

-- CreateIndex
CREATE INDEX "BusinessStaff_ownerId_idx" ON "BusinessStaff"("ownerId");

-- CreateIndex
CREATE INDEX "BusinessStaff_branchId_idx" ON "BusinessStaff"("branchId");

-- CreateIndex
CREATE INDEX "BusinessCustomer_branchId_idx" ON "BusinessCustomer"("branchId");

-- CreateIndex
CREATE INDEX "BusinessDocument_branchId_idx" ON "BusinessDocument"("branchId");

-- CreateIndex
CREATE INDEX "TradeCreditAgreement_branchId_idx" ON "TradeCreditAgreement"("branchId");

-- AddForeignKey
ALTER TABLE "BusinessBranch" ADD CONSTRAINT "BusinessBranch_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessStaff" ADD CONSTRAINT "BusinessStaff_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessStaff" ADD CONSTRAINT "BusinessStaff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessStaff" ADD CONSTRAINT "BusinessStaff_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "BusinessBranch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessCustomer" ADD CONSTRAINT "BusinessCustomer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "BusinessBranch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
