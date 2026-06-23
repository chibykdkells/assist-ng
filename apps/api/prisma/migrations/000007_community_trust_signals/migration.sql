-- AlterEnum
ALTER TYPE "AtsEventType" ADD VALUE IF NOT EXISTS 'COMMUNITY_ENDORSEMENT';
ALTER TYPE "AtsEventType" ADD VALUE IF NOT EXISTS 'COMMUNITY_CONCERN';

-- CreateEnum
CREATE TYPE "CommunitySignalType" AS ENUM ('ENDORSEMENT', 'CONCERN');

-- CreateTable
CREATE TABLE "CommunityTrustSignal" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "signalType" "CommunitySignalType" NOT NULL,
    "message" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommunityTrustSignal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CommunityTrustSignal_groupId_fromUserId_toUserId_key" ON "CommunityTrustSignal"("groupId", "fromUserId", "toUserId");

-- CreateIndex
CREATE INDEX "CommunityTrustSignal_groupId_idx" ON "CommunityTrustSignal"("groupId");

-- CreateIndex
CREATE INDEX "CommunityTrustSignal_fromUserId_idx" ON "CommunityTrustSignal"("fromUserId");

-- CreateIndex
CREATE INDEX "CommunityTrustSignal_toUserId_idx" ON "CommunityTrustSignal"("toUserId");

-- CreateIndex
CREATE INDEX "CommunityTrustSignal_signalType_idx" ON "CommunityTrustSignal"("signalType");

-- AddForeignKey
ALTER TABLE "CommunityTrustSignal" ADD CONSTRAINT "CommunityTrustSignal_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityTrustSignal" ADD CONSTRAINT "CommunityTrustSignal_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityTrustSignal" ADD CONSTRAINT "CommunityTrustSignal_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
