import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { NotificationChannel, NotificationDeliveryStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  EmailDeliveryAdapter,
  InAppDeliveryAdapter,
  type NotificationDeliveryAdapter,
  PushDeliveryAdapter,
  SmsDeliveryAdapter
} from "./notification-delivery.adapters";
import { NotificationDeliveryConfig } from "./notification-delivery.config";
import {
  notificationTemplateKeys,
  NotificationTemplateService,
  type NotificationTemplateKey
} from "./notification-template.service";

@Injectable()
export class NotificationDeliveryProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly adapters: Map<NotificationChannel, NotificationDeliveryAdapter>;
  private readonly logger = new Logger(NotificationDeliveryProcessor.name);
  private interval: NodeJS.Timeout | null = null;
  private processing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly deliveryConfig: NotificationDeliveryConfig,
    private readonly templateService: NotificationTemplateService,
    inAppAdapter: InAppDeliveryAdapter,
    emailAdapter: EmailDeliveryAdapter,
    smsAdapter: SmsDeliveryAdapter,
    pushAdapter: PushDeliveryAdapter
  ) {
    const adapters: Array<[NotificationChannel, NotificationDeliveryAdapter]> = [
      [inAppAdapter.channel, inAppAdapter],
      [emailAdapter.channel, emailAdapter],
      [smsAdapter.channel, smsAdapter],
      [pushAdapter.channel, pushAdapter]
    ];
    this.adapters = new Map(adapters);
  }

  onModuleInit() {
    this.interval = setInterval(() => {
      this.processQueuedDeliveries(this.deliveryConfig.getProcessorBatchSize()).catch((caught) => {
        const message = caught instanceof Error ? caught.message : "Notification processor failed.";
        this.logger.warn(message);
      });
    }, this.deliveryConfig.getProcessorIntervalMs());
    this.interval.unref?.();
  }

  onModuleDestroy() {
    if (this.interval) {
      clearInterval(this.interval);
    }
  }

  async processQueuedDeliveries(batchSize = 25) {
    if (this.processing) {
      return {
        processed: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        reason: "PROCESSOR_BUSY"
      };
    }

    this.processing = true;
    let sent = 0;
    let failed = 0;
    let skipped = 0;

    try {
      const deliveries = await this.prisma.notificationDelivery.findMany({
        where: { status: NotificationDeliveryStatus.QUEUED },
        include: {
          notification: {
            include: {
              user: {
                select: {
                  email: true,
                  firstName: true,
                  id: true,
                  lastName: true,
                  phone: true
                }
              }
            }
          }
        },
        orderBy: { createdAt: "asc" },
        take: Math.min(Math.max(batchSize, 1), 100)
      });

      for (const delivery of deliveries) {
        const adapter = this.adapters.get(delivery.channel);
        if (!adapter) {
          skipped += 1;
          await this.prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: NotificationDeliveryStatus.FAILED,
              attemptedAt: new Date(),
              errorMessage: `No adapter configured for ${delivery.channel}.`
            }
          });
          continue;
        }

        try {
          const deliveryCopy = this.renderDeliveryCopy(delivery);
          const result = await adapter.send({
            body: deliveryCopy.body,
            channel: delivery.channel,
            notificationId: delivery.notificationId,
            recipient: {
              email: delivery.notification.user.email,
              firstName: delivery.notification.user.firstName,
              lastName: delivery.notification.user.lastName,
              phone: delivery.notification.user.phone,
              userId: delivery.notification.user.id
            },
            title: deliveryCopy.title
          });

          await this.prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: NotificationDeliveryStatus.SENT,
              provider: result.provider,
              providerRef: result.providerRef,
              attemptedAt: new Date(),
              errorMessage: null
            }
          });
          sent += 1;
        } catch (caught) {
          failed += 1;
          const message = caught instanceof Error ? caught.message : "Delivery adapter failed.";
          this.logger.warn(`Notification delivery ${delivery.id} failed: ${message}`);
          await this.prisma.notificationDelivery.update({
            where: { id: delivery.id },
            data: {
              status: NotificationDeliveryStatus.FAILED,
              attemptedAt: new Date(),
              errorMessage: message
            }
          });
        }
      }

      return {
        processed: deliveries.length,
        sent,
        failed,
        skipped
      };
    } finally {
      this.processing = false;
    }
  }

  private renderDeliveryCopy(delivery: {
    channel: NotificationChannel;
    notification: {
      body: string;
      metadata: unknown;
      title: string;
    };
  }) {
    const metadata = this.toRecord(delivery.notification.metadata);
    const templateKey = metadata?.templateKey;
    if (!metadata || !this.isTemplateKey(templateKey)) {
      return {
        title: delivery.notification.title,
        body: delivery.notification.body
      };
    }

    return this.templateService.render({
      channel: delivery.channel,
      key: templateKey,
      locale: typeof metadata.templateLocale === "string" ? metadata.templateLocale : "en-NG",
      variables: this.toTemplateVariables(metadata.templateVariables)
    });
  }

  private isTemplateKey(value: unknown): value is NotificationTemplateKey {
    return typeof value === "string" && notificationTemplateKeys.includes(value as NotificationTemplateKey);
  }

  private toRecord(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  }

  private toTemplateVariables(value: unknown) {
    const record = this.toRecord(value);
    if (!record) {
      return {};
    }

    return Object.entries(record).reduce<Record<string, string | number | boolean | null>>((result, [key, entry]) => {
      if (typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean" || entry === null) {
        result[key] = entry;
      }
      return result;
    }, {});
  }
}
