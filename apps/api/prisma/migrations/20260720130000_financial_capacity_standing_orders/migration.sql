-- CreateTable
CREATE TABLE "UserBankLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "monoAccountId" TEXT NOT NULL,
    "accountNumber" TEXT,
    "accountName" TEXT,
    "bankName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "stableIncome" BIGINT,
    "incomeConsistency" INTEGER,
    "disposableCashFlow" BIGINT,
    "existingRepayments" BIGINT,
    "spendingBehavior" TEXT,
    "incomeDiversity" INTEGER,
    "cashReserve" BIGINT,
    "lastUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserBankLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StandingOrder" (
    "id" TEXT NOT NULL,
    "bankLinkId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "monoMandateId" TEXT,
    "amount" BIGINT NOT NULL,
    "frequency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "authorizedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StandingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserBankLink_userId_key" ON "UserBankLink"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "StandingOrder_agreementId_key" ON "StandingOrder"("agreementId");

-- AddForeignKey
ALTER TABLE "UserBankLink" ADD CONSTRAINT "UserBankLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandingOrder" ADD CONSTRAINT "StandingOrder_bankLinkId_fkey" FOREIGN KEY ("bankLinkId") REFERENCES "UserBankLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

