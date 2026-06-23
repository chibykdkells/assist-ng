-- CreateEnum
CREATE TYPE "GovernanceProposalType" AS ENUM ('PAYOUT_ORDER_CHANGE');

-- CreateEnum
CREATE TYPE "GovernanceProposalState" AS ENUM ('OPEN', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "GovernanceVoteChoice" AS ENUM ('APPROVE', 'REJECT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'GOVERNANCE_PROPOSAL_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'GOVERNANCE_VOTE_CAST';
ALTER TYPE "AuditAction" ADD VALUE 'GOVERNANCE_PROPOSAL_EXTENDED';
ALTER TYPE "AuditAction" ADD VALUE 'GOVERNANCE_PROPOSAL_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'GOVERNANCE_PROPOSAL_REJECTED';

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'GOVERNANCE';

-- AlterTable
ALTER TABLE "GroupMember" ADD COLUMN     "payoutOrder" INTEGER;

-- CreateTable
CREATE TABLE "GovernanceProposal" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "type" "GovernanceProposalType" NOT NULL DEFAULT 'PAYOUT_ORDER_CHANGE',
    "state" "GovernanceProposalState" NOT NULL DEFAULT 'OPEN',
    "payload" JSONB NOT NULL,
    "quorumRequired" INTEGER NOT NULL,
    "votingStartsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "votingEndsAt" TIMESTAMP(3) NOT NULL,
    "extensionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "GovernanceProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovernanceVote" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vote" "GovernanceVoteChoice" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GovernanceVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GovernanceProposal_groupId_idx" ON "GovernanceProposal"("groupId");

-- CreateIndex
CREATE INDEX "GovernanceProposal_state_idx" ON "GovernanceProposal"("state");

-- CreateIndex
CREATE INDEX "GovernanceVote_proposalId_idx" ON "GovernanceVote"("proposalId");

-- CreateIndex
CREATE INDEX "GovernanceVote_userId_idx" ON "GovernanceVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GovernanceVote_proposalId_userId_key" ON "GovernanceVote"("proposalId", "userId");

-- AddForeignKey
ALTER TABLE "GovernanceProposal" ADD CONSTRAINT "GovernanceProposal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceProposal" ADD CONSTRAINT "GovernanceProposal_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceVote" ADD CONSTRAINT "GovernanceVote_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "GovernanceProposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernanceVote" ADD CONSTRAINT "GovernanceVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
