CREATE TYPE "UserRole" AS ENUM (
  'INDIVIDUAL_USER',
  'GROUP_ADMIN',
  'COOPERATIVE_ADMIN',
  'PLATFORM_ADMIN'
);

CREATE TYPE "VerificationLevel" AS ENUM (
  'LEVEL_0',
  'LEVEL_1',
  'LEVEL_2',
  'LEVEL_3'
);

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'INDIVIDUAL_USER',
  "verificationLevel" "VerificationLevel" NOT NULL DEFAULT 'LEVEL_0',
  "emailVerifiedAt" TIMESTAMP(3),
  "phoneVerifiedAt" TIMESTAMP(3),
  "lastLoginAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE INDEX "User_role_idx" ON "User"("role");
CREATE INDEX "User_verificationLevel_idx" ON "User"("verificationLevel");

