import { IsEnum, IsObject, IsOptional, IsString } from "class-validator";
import { NotificationChannel } from "@prisma/client";
import { notificationTemplateKeys, type NotificationTemplateKey } from "../notification-template.service";

export class NotificationTemplatePreviewDto {
  @IsEnum(notificationTemplateKeys)
  templateKey!: NotificationTemplateKey;

  @IsEnum(["IN_APP", "EMAIL", "SMS", "PUSH"])
  channel!: NotificationChannel;

  @IsString()
  @IsOptional()
  locale?: string;

  @IsObject()
  @IsOptional()
  variables?: Record<string, string | number | boolean | null>;
}
