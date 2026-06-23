ALTER TYPE "AuditAction" ADD VALUE 'NOTIFICATION_TEMPLATE_DRAFT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'NOTIFICATION_TEMPLATE_APPROVED';

CREATE TYPE "NotificationTemplateVersionStatus" AS ENUM ('DRAFT', 'APPROVED');

CREATE TABLE "NotificationTemplateVersion" (
  "id" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'en-NG',
  "channel" "NotificationChannel" NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "status" "NotificationTemplateVersionStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL,
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "NotificationTemplateVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "NotificationTemplateVersion_templateKey_locale_channel_version_key"
  ON "NotificationTemplateVersion"("templateKey", "locale", "channel", "version");

CREATE INDEX "NotificationTemplateVersion_templateKey_locale_channel_status_idx"
  ON "NotificationTemplateVersion"("templateKey", "locale", "channel", "status");

CREATE INDEX "NotificationTemplateVersion_createdById_idx"
  ON "NotificationTemplateVersion"("createdById");

CREATE INDEX "NotificationTemplateVersion_approvedById_idx"
  ON "NotificationTemplateVersion"("approvedById");

CREATE INDEX "NotificationTemplateVersion_createdAt_idx"
  ON "NotificationTemplateVersion"("createdAt");

ALTER TABLE "NotificationTemplateVersion"
  ADD CONSTRAINT "NotificationTemplateVersion_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "NotificationTemplateVersion"
  ADD CONSTRAINT "NotificationTemplateVersion_approvedById_fkey"
  FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
