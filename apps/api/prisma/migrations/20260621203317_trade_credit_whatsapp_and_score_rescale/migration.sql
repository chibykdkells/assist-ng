-- AlterTable
ALTER TABLE "AssistScore" ALTER COLUMN "score" SET DEFAULT 50;

-- AlterTable
ALTER TABLE "TradeCreditAgreement" ADD COLUMN     "buyerPhone" TEXT,
ADD COLUMN     "buyerWhatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsappInviteSentAt" TIMESTAMP(3);

