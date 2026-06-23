CREATE TYPE "WalletProvider" AS ENUM (
  'MOCK',
  'FINTAVA',
  'LOMA'
);

CREATE TYPE "WalletStatus" AS ENUM (
  'PENDING',
  'ACTIVE',
  'SUSPENDED'
);

CREATE TABLE "Wallet" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "provider" "WalletProvider" NOT NULL DEFAULT 'MOCK',
  "providerWalletReference" TEXT NOT NULL,
  "status" "WalletStatus" NOT NULL DEFAULT 'ACTIVE',
  "balanceCached" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserVerification" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "emailVerifiedAt" TIMESTAMP(3),
  "phoneVerifiedAt" TIMESTAMP(3),
  "identityVerifiedAt" TIMESTAMP(3),
  "selfieReference" TEXT,
  "bankOwnershipVerifiedAt" TIMESTAMP(3),
  "monoConnectionReference" TEXT,
  "financialProfileVerifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "UserVerification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Wallet_userId_key" ON "Wallet"("userId");
CREATE UNIQUE INDEX "Wallet_providerWalletReference_key" ON "Wallet"("providerWalletReference");
CREATE UNIQUE INDEX "UserVerification_userId_key" ON "UserVerification"("userId");

ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UserVerification" ADD CONSTRAINT "UserVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
