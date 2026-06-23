-- CreateEnum
CREATE TYPE "PayoutOrderMethod" AS ENUM ('FIXED_ORDER', 'RANDOM_DRAW', 'ADMIN_ASSIGNED', 'VOTING_BASED');

-- AlterTable
ALTER TABLE "ContributionCycle" ADD COLUMN     "lateFeeTotalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ContributionPayment" ADD COLUMN     "lateFeeAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "payoutOrderMethod" "PayoutOrderMethod" NOT NULL DEFAULT 'FIXED_ORDER';
