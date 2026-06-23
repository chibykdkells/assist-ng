-- AlterEnum
ALTER TYPE "NotificationChannel" ADD VALUE 'WHATSAPP';

-- AlterTable
ALTER TABLE "P2PAgreement" ADD COLUMN     "borrowerPhone" TEXT,
ADD COLUMN     "borrowerWhatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsappInviteSentAt" TIMESTAMP(3);

