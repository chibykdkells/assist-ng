ALTER TABLE "P2PAgreement"
ADD COLUMN "governingLawCountry" TEXT NOT NULL DEFAULT 'NG',
ADD COLUMN "agreementDocumentTitle" TEXT,
ADD COLUMN "agreementDocumentBody" TEXT,
ADD COLUMN "agreementDocumentHash" TEXT,
ADD COLUMN "agreementVersion" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "acceptedDocumentHash" TEXT,
ADD COLUMN "acceptedAt" TIMESTAMP(3),
ADD COLUMN "acceptedByIp" TEXT,
ADD COLUMN "acceptedByUserAgent" TEXT;
