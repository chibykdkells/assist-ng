import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import {
  EmailDeliveryAdapter,
  InAppDeliveryAdapter,
  PushDeliveryAdapter,
  SmsDeliveryAdapter
} from "./notification-delivery.adapters";
import { NotificationDeliveryConfig } from "./notification-delivery.config";
import { NotificationDeliveryProcessor } from "./notification-delivery.processor";
import { NotificationTemplateService } from "./notification-template.service";
import { NotificationsController } from "./notifications.controller";
import { NotificationsService } from "./notifications.service";

@Module({
  imports: [AuditModule, AuthModule, PrismaModule],
  controllers: [NotificationsController],
  providers: [
    EmailDeliveryAdapter,
    InAppDeliveryAdapter,
    NotificationDeliveryConfig,
    NotificationDeliveryProcessor,
    NotificationTemplateService,
    NotificationsService,
    PushDeliveryAdapter,
    SmsDeliveryAdapter
  ],
  exports: [NotificationDeliveryProcessor, NotificationsService]
})
export class NotificationsModule {}
