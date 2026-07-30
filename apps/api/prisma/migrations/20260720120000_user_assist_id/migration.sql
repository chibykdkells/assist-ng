-- AlterTable
ALTER TABLE "User" ADD COLUMN     "assistId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_assistId_key" ON "User"("assistId");

