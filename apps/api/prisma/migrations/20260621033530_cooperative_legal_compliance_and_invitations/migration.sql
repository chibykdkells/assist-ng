-- CreateEnum
CREATE TYPE "CooperativeVerificationStatus" AS ENUM ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CooperativeInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_VERIFIED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_INVITATION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_INVITATION_ACCEPTED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_INVITATION_DECLINED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_BULK_MEMBERS_ADDED';

-- AlterTable
ALTER TABLE "Cooperative" ADD COLUMN     "legalName" TEXT NOT NULL,
ADD COLUMN     "registrationCertificateReference" TEXT NOT NULL,
ADD COLUMN     "registrationNumber" TEXT NOT NULL,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "tin" TEXT NOT NULL,
ADD COLUMN     "verificationStatus" "CooperativeVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" TEXT;

-- CreateTable
CREATE TABLE "CooperativeInvitation" (
    "id" TEXT NOT NULL,
    "cooperativeId" TEXT NOT NULL,
    "invitedUserId" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "status" "CooperativeInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "CooperativeInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CooperativeInvitation_invitedUserId_idx" ON "CooperativeInvitation"("invitedUserId");

-- CreateIndex
CREATE INDEX "CooperativeInvitation_invitedById_idx" ON "CooperativeInvitation"("invitedById");

-- CreateIndex
CREATE INDEX "CooperativeInvitation_cooperativeId_idx" ON "CooperativeInvitation"("cooperativeId");

-- CreateIndex
CREATE INDEX "CooperativeInvitation_status_idx" ON "CooperativeInvitation"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CooperativeInvitation_cooperativeId_invitedUserId_key" ON "CooperativeInvitation"("cooperativeId", "invitedUserId");

-- CreateIndex
CREATE UNIQUE INDEX "Cooperative_registrationNumber_key" ON "Cooperative"("registrationNumber");

-- CreateIndex
CREATE INDEX "Cooperative_verificationStatus_idx" ON "Cooperative"("verificationStatus");

-- AddForeignKey
ALTER TABLE "Cooperative" ADD CONSTRAINT "Cooperative_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeInvitation" ADD CONSTRAINT "CooperativeInvitation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeInvitation" ADD CONSTRAINT "CooperativeInvitation_invitedUserId_fkey" FOREIGN KEY ("invitedUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeInvitation" ADD CONSTRAINT "CooperativeInvitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

