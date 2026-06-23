import { IsEnum, IsIn, IsOptional, IsString, MinLength } from "class-validator";
import { NotificationChannel } from "@prisma/client";
import { notificationTemplateKeys } from "../notification-template.service";

export class CreateNotificationTemplateVersionDto {
  @IsIn(notificationTemplateKeys)
  templateKey!: string;

  @IsEnum(NotificationChannel)
  channel!: NotificationChannel;

  @IsOptional()
  @IsString()
  locale?: string;

  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  @MinLength(2)
  body!: string;
}
