CREATE TYPE "TradeCreditAgreementType" AS ENUM ('GOODS', 'SERVICE');

ALTER TABLE "TradeCreditAgreement"
ADD COLUMN "agreementType" "TradeCreditAgreementType" NOT NULL DEFAULT 'GOODS',
ADD COLUMN "slaSummary" TEXT,
ADD COLUMN "governingLawCountry" TEXT NOT NULL DEFAULT 'NG',
ADD COLUMN "agreementDocumentTitle" TEXT,
ADD COLUMN "agreementDocumentBody" TEXT,
ADD COLUMN "agreementDocumentHash" TEXT,
ADD COLUMN "agreementVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "invoiceDocumentId" TEXT,
ADD COLUMN "acceptedDocumentHash" TEXT,
ADD COLUMN "acceptedAt" TIMESTAMP(3),
ADD COLUMN "acceptedByIp" TEXT,
ADD COLUMN "acceptedByUserAgent" TEXT;
