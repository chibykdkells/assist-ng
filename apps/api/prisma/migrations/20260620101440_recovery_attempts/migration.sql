-- CreateEnum
CREATE TYPE "RecoveryAttemptStatus" AS ENUM ('SUCCEEDED', 'FAILED');

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'RECOVERY_ATTEMPT_RECORDED';

-- CreateTable
CREATE TABLE "RecoveryAttempt" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" "RecoveryAttemptStatus" NOT NULL,
    "providerReference" TEXT,
    "failureReason" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RecoveryAttempt_groupId_idx" ON "RecoveryAttempt"("groupId");

-- CreateIndex
CREATE INDEX "RecoveryAttempt_cycleId_idx" ON "RecoveryAttempt"("cycleId");

-- CreateIndex
CREATE INDEX "RecoveryAttempt_userId_idx" ON "RecoveryAttempt"("userId");

-- AddForeignKey
ALTER TABLE "RecoveryAttempt" ADD CONSTRAINT "RecoveryAttempt_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryAttempt" ADD CONSTRAINT "RecoveryAttempt_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "ContributionCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryAttempt" ADD CONSTRAINT "RecoveryAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
