-- CreateTable
CREATE TABLE "BusinessCatalogItem" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "unitPrice" DECIMAL(14,2),
    "timesUsed" INTEGER NOT NULL DEFAULT 1,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessCatalogItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BusinessCatalogItem_ownerId_normalizedName_key" ON "BusinessCatalogItem"("ownerId", "normalizedName");

-- CreateIndex
CREATE INDEX "BusinessCatalogItem_ownerId_lastUsedAt_idx" ON "BusinessCatalogItem"("ownerId", "lastUsedAt");

-- AddForeignKey
ALTER TABLE "BusinessCatalogItem" ADD CONSTRAINT "BusinessCatalogItem_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
