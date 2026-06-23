ALTER TABLE "GroupMember"
  ADD COLUMN "adminFeeMode" "AdminFeeMode" NOT NULL DEFAULT 'TOP_UP';

ALTER TABLE "GroupJoinConsent"
  ADD COLUMN "adminFeeMode" "AdminFeeMode" NOT NULL DEFAULT 'TOP_UP';
