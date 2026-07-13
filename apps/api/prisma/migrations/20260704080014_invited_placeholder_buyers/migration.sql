-- AlterTable
ALTER TABLE "User" ADD COLUMN     "invitedAt" TIMESTAMP(3),
ADD COLUMN     "isPlaceholder" BOOLEAN NOT NULL DEFAULT false;
