CREATE TYPE "AtsConfidence" AS ENUM (
  'LOW',
  'MEDIUM',
  'HIGH'
);

CREATE TYPE "AtsEventType" AS ENUM (
  'ON_TIME_PAYMENT',
  'PAID_DURING_GRACE',
  'DEFAULT',
  'RECOVERY'
);

CREATE TABLE "AssistScore" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "score" INTEGER NOT NULL DEFAULT 500,
  "confidence" "AtsConfidence" NOT NULL DEFAULT 'LOW',
  "identityTrustScore" INTEGER NOT NULL DEFAULT 0,
  "financialStabilityScore" INTEGER NOT NULL DEFAULT 0,
  "contributionReliabilityScore" INTEGER NOT NULL DEFAULT 0,
  "communityTrustScore" INTEGER NOT NULL DEFAULT 0,
  "walletDisciplineScore" INTEGER NOT NULL DEFAULT 0,
  "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AssistScore_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistScoreEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "groupId" TEXT,
  "cycleId" TEXT,
  "eventType" "AtsEventType" NOT NULL,
  "points" INTEGER NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AssistScoreEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssistScore_userId_key" ON "AssistScore"("userId");
CREATE INDEX "AssistScoreEvent_userId_idx" ON "AssistScoreEvent"("userId");
CREATE INDEX "AssistScoreEvent_groupId_idx" ON "AssistScoreEvent"("groupId");
CREATE INDEX "AssistScoreEvent_cycleId_idx" ON "AssistScoreEvent"("cycleId");
CREATE INDEX "AssistScoreEvent_eventType_idx" ON "AssistScoreEvent"("eventType");

ALTER TABLE "AssistScore" ADD CONSTRAINT "AssistScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistScoreEvent" ADD CONSTRAINT "AssistScoreEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistScoreEvent" ADD CONSTRAINT "AssistScoreEvent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssistScoreEvent" ADD CONSTRAINT "AssistScoreEvent_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "ContributionCycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;
