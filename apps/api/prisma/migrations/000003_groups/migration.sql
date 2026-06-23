CREATE TYPE "ContributionFrequency" AS ENUM (
  'DAILY',
  'WEEKLY',
  'MONTHLY'
);

CREATE TYPE "GroupTrustTier" AS ENUM (
  'STANDARD',
  'ENHANCED',
  'PREMIUM_TRUST'
);

CREATE TYPE "EnforcementMode" AS ENUM (
  'LENIENT',
  'STANDARD',
  'STRICT'
);

CREATE TYPE "GroupVisibility" AS ENUM (
  'PUBLIC',
  'PRIVATE'
);

CREATE TYPE "CollectionMethod" AS ENUM (
  'WALLET',
  'BANK_TRANSFER'
);

CREATE TYPE "PayoutMethod" AS ENUM (
  'ROTATIONAL',
  'SAVINGS',
  'CONTRIBUTION_ONLY'
);

CREATE TYPE "GroupStatus" AS ENUM (
  'DRAFT',
  'OPEN',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED'
);

CREATE TYPE "GroupMemberRole" AS ENUM (
  'ADMIN',
  'MEMBER'
);

CREATE TYPE "GroupMemberStatus" AS ENUM (
  'ACTIVE',
  'REMOVED',
  'EXITED'
);

CREATE TABLE "Group" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "contributionAmount" DECIMAL(14,2) NOT NULL,
  "contributionFrequency" "ContributionFrequency" NOT NULL,
  "memberCap" INTEGER NOT NULL,
  "visibility" "GroupVisibility" NOT NULL DEFAULT 'PUBLIC',
  "collectionMethod" "CollectionMethod" NOT NULL DEFAULT 'WALLET',
  "trustTier" "GroupTrustTier" NOT NULL DEFAULT 'STANDARD',
  "enforcementMode" "EnforcementMode" NOT NULL DEFAULT 'STANDARD',
  "payoutMethod" "PayoutMethod" NOT NULL DEFAULT 'ROTATIONAL',
  "status" "GroupStatus" NOT NULL DEFAULT 'OPEN',
  "createdById" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GroupMember" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "GroupMemberRole" NOT NULL DEFAULT 'MEMBER',
  "status" "GroupMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GroupJoinConsent" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "termsVersion" TEXT NOT NULL,
  "consentedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GroupJoinConsent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Group_status_idx" ON "Group"("status");
CREATE INDEX "Group_visibility_idx" ON "Group"("visibility");
CREATE INDEX "Group_createdById_idx" ON "Group"("createdById");
CREATE UNIQUE INDEX "GroupMember_groupId_userId_key" ON "GroupMember"("groupId", "userId");
CREATE INDEX "GroupMember_userId_idx" ON "GroupMember"("userId");
CREATE INDEX "GroupMember_groupId_idx" ON "GroupMember"("groupId");
CREATE UNIQUE INDEX "GroupJoinConsent_groupId_userId_key" ON "GroupJoinConsent"("groupId", "userId");
CREATE INDEX "GroupJoinConsent_userId_idx" ON "GroupJoinConsent"("userId");
CREATE INDEX "GroupJoinConsent_groupId_idx" ON "GroupJoinConsent"("groupId");

ALTER TABLE "Group" ADD CONSTRAINT "Group_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupJoinConsent" ADD CONSTRAINT "GroupJoinConsent_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GroupJoinConsent" ADD CONSTRAINT "GroupJoinConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
