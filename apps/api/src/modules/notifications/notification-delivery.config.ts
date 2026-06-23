import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NotificationChannel } from "@prisma/client";

export type NotificationProviderMode = "DISABLED" | "LOG" | "STUB";

@Injectable()
export class NotificationDeliveryConfig {
  constructor(private readonly config: ConfigService) {}

  getProviderMode(channel: NotificationChannel): NotificationProviderMode {
    const value = this.config.get<string>(this.providerKey(channel), this.defaultProvider(channel));
    const normalized = value.trim().toUpperCase();

    if (normalized === "DISABLED" || normalized === "LOG" || normalized === "STUB") {
      return normalized;
    }

    return this.defaultProvider(channel);
  }

  getProviderName(channel: NotificationChannel) {
    const mode = this.getProviderMode(channel);
    if (mode === "DISABLED") {
      return null;
    }
    if (mode === "LOG") {
      return `${channel}_LOG`;
    }
    if (channel === NotificationChannel.IN_APP) {
      return "ASSIST_IN_APP";
    }

    return `${channel}_STUB`;
  }

  getProcessorBatchSize() {
    return this.parsePositiveInt(this.config.get<string>("NOTIFICATION_DELIVERY_BATCH_SIZE"), 25, 100);
  }

  getProcessorIntervalMs() {
    return this.parsePositiveInt(this.config.get<string>("NOTIFICATION_DELIVERY_INTERVAL_MS"), 30000, 300000);
  }

  private defaultProvider(channel: NotificationChannel): NotificationProviderMode {
    return channel === NotificationChannel.IN_APP ? "STUB" : "STUB";
  }

  private parsePositiveInt(value: string | undefined, fallback: number, max: number) {
    if (!value?.trim()) {
      return fallback;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return fallback;
    }

    return Math.min(parsed, max);
  }

  private providerKey(channel: NotificationChannel) {
    return `NOTIFICATION_${channel}_PROVIDER`;
  }
}
