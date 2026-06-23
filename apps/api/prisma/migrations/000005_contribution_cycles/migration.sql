CREATE TYPE "CycleState" AS ENUM (
  'COLLECTING',
  'GRACE',
  'READY_TO_PAY',
  'PAYOUT_PENDING',
  'PAID',
  'NEEDS_ATTENTION',
  'MEMBER_EXIT_REVIEW'
);

CREATE TYPE "ContributionPaymentStatus" AS ENUM (
  'PENDING',
  'PAID',
  'FAILED'
);

CREATE TYPE "PayoutStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED'
);

CREATE TABLE "ContributionCycle" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "cycleNumber" INTEGER NOT NULL,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "graceEndsAt" TIMESTAMP(3),
  "recipientUserId" TEXT NOT NULL,
  "state" "CycleState" NOT NULL DEFAULT 'COLLECTING',
  "expectedTotal" DECIMAL(14,2) NOT NULL,
  "collectedTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "platformFeeAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "payoutAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ContributionCycle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContributionPayment" (
  "id" TEXT NOT NULL,
  "cycleId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "walletTransactionId" TEXT,
  "amount" DECIMAL(14,2) NOT NULL,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "paidAt" TIMESTAMP(3),
  "status" "ContributionPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "failureReason" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ContributionPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payout" (
  "id" TEXT NOT NULL,
  "cycleId" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "recipientUserId" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "platformFeeAmount" DECIMAL(14,2) NOT NULL,
  "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
  "providerReference" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "initiatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "failureReason" TEXT,

  CONSTRAINT "Payout_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContributionCycle_groupId_cycleNumber_key" ON "ContributionCycle"("groupId", "cycleNumber");
CREATE INDEX "ContributionCycle_groupId_idx" ON "ContributionCycle"("groupId");
CREATE INDEX "ContributionCycle_recipientUserId_idx" ON "ContributionCycle"("recipientUserId");
CREATE INDEX "ContributionCycle_state_idx" ON "ContributionCycle"("state");
CREATE UNIQUE INDEX "ContributionPayment_idempotencyKey_key" ON "ContributionPayment"("idempotencyKey");
CREATE UNIQUE INDEX "ContributionPayment_cycleId_userId_key" ON "ContributionPayment"("cycleId", "userId");
CREATE INDEX "ContributionPayment_groupId_idx" ON "ContributionPayment"("groupId");
CREATE INDEX "ContributionPayment_userId_idx" ON "ContributionPayment"("userId");
CREATE INDEX "ContributionPayment_status_idx" ON "ContributionPayment"("status");
CREATE UNIQUE INDEX "Payout_cycleId_key" ON "Payout"("cycleId");
CREATE UNIQUE INDEX "Payout_idempotencyKey_key" ON "Payout"("idempotencyKey");
CREATE INDEX "Payout_groupId_idx" ON "Payout"("groupId");
CREATE INDEX "Payout_recipientUserId_idx" ON "Payout"("recipientUserId");
CREATE INDEX "Payout_status_idx" ON "Payout"("status");

ALTER TABLE "ContributionCycle" ADD CONSTRAINT "ContributionCycle_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContributionCycle" ADD CONSTRAINT "ContributionCycle_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContributionPayment" ADD CONSTRAINT "ContributionPayment_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "ContributionCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContributionPayment" ADD CONSTRAINT "ContributionPayment_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ContributionPayment" ADD CONSTRAINT "ContributionPayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "ContributionCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
