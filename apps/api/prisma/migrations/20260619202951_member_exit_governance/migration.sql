-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'MEMBER_EXIT_PROPOSAL_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'MEMBER_EXIT_MEMBER_REMOVED';
ALTER TYPE "AuditAction" ADD VALUE 'GROUP_TERMINATED';

-- AlterEnum
ALTER TYPE "GovernanceProposalType" ADD VALUE 'MEMBER_EXIT';
