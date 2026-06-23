-- CreateEnum
CREATE TYPE "CooperativeProposalType" AS ENUM ('ADMIN_DEMOTION', 'MEMBER_REMOVAL');

-- CreateEnum
CREATE TYPE "CooperativeProposalState" AS ENUM ('OPEN', 'APPROVED', 'REJECTED', 'EXPIRED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_MEMBER_PROMOTED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_GOVERNANCE_PROPOSAL_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_GOVERNANCE_VOTE_CAST';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_GOVERNANCE_PROPOSAL_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'COOPERATIVE_GOVERNANCE_PROPOSAL_REJECTED';

-- CreateTable
CREATE TABLE "CooperativeProposal" (
    "id" TEXT NOT NULL,
    "cooperativeId" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "targetMemberId" TEXT NOT NULL,
    "type" "CooperativeProposalType" NOT NULL,
    "state" "CooperativeProposalState" NOT NULL DEFAULT 'OPEN',
    "reason" TEXT NOT NULL,
    "quorumRequired" INTEGER NOT NULL,
    "votingEndsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "CooperativeProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CooperativeProposalVote" (
    "id" TEXT NOT NULL,
    "proposalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vote" "GovernanceVoteChoice" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CooperativeProposalVote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CooperativeProposal_cooperativeId_idx" ON "CooperativeProposal"("cooperativeId");

-- CreateIndex
CREATE INDEX "CooperativeProposal_state_idx" ON "CooperativeProposal"("state");

-- CreateIndex
CREATE INDEX "CooperativeProposal_targetMemberId_idx" ON "CooperativeProposal"("targetMemberId");

-- CreateIndex
CREATE INDEX "CooperativeProposalVote_proposalId_idx" ON "CooperativeProposalVote"("proposalId");

-- CreateIndex
CREATE INDEX "CooperativeProposalVote_userId_idx" ON "CooperativeProposalVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CooperativeProposalVote_proposalId_userId_key" ON "CooperativeProposalVote"("proposalId", "userId");

-- AddForeignKey
ALTER TABLE "CooperativeProposal" ADD CONSTRAINT "CooperativeProposal_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeProposal" ADD CONSTRAINT "CooperativeProposal_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeProposal" ADD CONSTRAINT "CooperativeProposal_targetMemberId_fkey" FOREIGN KEY ("targetMemberId") REFERENCES "CooperativeMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeProposalVote" ADD CONSTRAINT "CooperativeProposalVote_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "CooperativeProposal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CooperativeProposalVote" ADD CONSTRAINT "CooperativeProposalVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

