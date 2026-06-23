ALTER TABLE "Group"
  ADD COLUMN "adminFeeEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ContributionCycle"
  ADD COLUMN "adminFeeEnabled" BOOLEAN NOT NULL DEFAULT false;
