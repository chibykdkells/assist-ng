-- CreateEnum
CREATE TYPE "CustomerSource" AS ENUM ('MANUAL', 'INVOICE', 'INVOICE_SCAN', 'TRADE_CREDIT');

-- CreateTable
CREATE TABLE "BusinessCustomer" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "source" "CustomerSource" NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessCustomer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BusinessCustomer_ownerId_idx" ON "BusinessCustomer"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCustomer_ownerId_phone_key" ON "BusinessCustomer"("ownerId", "phone");

-- AddForeignKey
ALTER TABLE "BusinessCustomer" ADD CONSTRAINT "BusinessCustomer_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
