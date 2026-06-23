import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationTemplateVersionStatus,
  NotificationType,
  type NotificationPreference,
  type Prisma
} from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationDeliveryConfig } from "./notification-delivery.config";
import {
  notificationTemplateKeys,
  NotificationTemplateService,
  type NotificationTemplateKey
} from "./notification-template.service";

type NotificationFilters = {
  type?: string;
  status?: string;
  take?: string;
};

type DeliveryFilters = {
  channel?: string;
  status?: string;
  take?: string;
};

type TemplateTestSendFilters = DeliveryFilters & {
  templateKey?: string;
};

type TemplateVersionFilters = {
  channel?: string;
  locale?: string;
  status?: string;
  take?: string;
  templateKey?: string;
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly auditService: AuditService,
    private readonly deliveryConfig: NotificationDeliveryConfig,
    private readonly templateService: NotificationTemplateService,
    private readonly prisma: PrismaService
  ) {}

  async create(input: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    metadata?: Prisma.InputJsonObject;
  }) {
    const preference = await this.ensurePreference(input.userId);
    const notification = await this.prisma.notification.create({
      data: input
    });

    await this.prisma.notificationDelivery.createMany({
      data: this.buildDeliveryStubs(notification.id, preference)
    });
  }

  /**
   * One-off WhatsApp send, bypassing the per-user channel preference and
   * the queued delivery processor — this is an explicit invite triggered
   * by another user's action (e.g. a lender inviting a borrower to a P2P
   * agreement), not a routine notification the recipient subscribed to.
   * Mocked like every other delivery channel in this codebase: marks the
   * delivery SENT immediately rather than actually calling a WhatsApp API.
   */
  async sendWhatsAppMessage(input: {
    userId: string;
    title: string;
    body: string;
    metadata?: Prisma.InputJsonObject;
  }) {
    const notification = await this.prisma.notification.create({
      data: { userId: input.userId, type: "SYSTEM", title: input.title, body: input.body, metadata: input.metadata }
    });

    await this.prisma.notificationDelivery.create({
      data: {
        notificationId: notification.id,
        channel: "WHATSAPP",
        status: "SENT",
        provider: "STUB-WHATSAPP",
        providerRef: `whatsapp-${notification.id}`,
        attemptedAt: new Date()
      }
    });

    return notification;
  }

  async createFromTemplate(input: {
    userId: string;
    type: NotificationType;
    templateKey: NotificationTemplateKey;
    variables?: Record<string, string | number | boolean | null | undefined>;
    locale?: string;
    metadata?: Prisma.InputJsonObject;
  }) {
    const rendered = await this.renderTemplate({
      channel: undefined,
      key: input.templateKey,
      locale: input.locale,
      variables: input.variables
    });
    return this.create({
      userId: input.userId,
      type: input.type,
      title: rendered.title,
      body: rendered.body,
      metadata: {
        ...(input.metadata ?? {}),
        templateKey: input.templateKey,
        templateLocale: input.locale ?? "en-NG",
        templateVariables: this.toTemplateVariablesJson(input.variables ?? {})
      }
    });
  }

  async previewTemplate(input: {
    actorUserId?: string;
    channel: NotificationChannel;
    templateKey: NotificationTemplateKey;
    variables?: Record<string, string | number | boolean | null | undefined>;
    locale?: string;
  }) {
    const preview = await this.renderTemplatePreview(input);

    await this.auditService.record({
      actorUserId: input.actorUserId,
      action: "NOTIFICATION_TEMPLATE_PREVIEWED",
      targetType: "NotificationTemplate",
      targetId: input.templateKey,
      metadata: {
        channel: input.channel,
        locale: preview.locale,
        variables: this.toTemplateVariablesJson(input.variables ?? {})
      }
    });

    return {
      template: preview
    };
  }

  async sendTemplateTest(input: {
    actorUserId?: string;
    userId: string;
    channel: NotificationChannel;
    templateKey: NotificationTemplateKey;
    variables?: Record<string, string | number | boolean | null | undefined>;
    locale?: string;
  }) {
    const preview = await this.renderTemplatePreview(input);
    const preference = await this.ensurePreference(input.userId);
    const nextPreference = {
      inAppEnabled: input.channel === "IN_APP" ? true : preference.inAppEnabled,
      emailEnabled: input.channel === "EMAIL" ? true : preference.emailEnabled,
      smsEnabled: input.channel === "SMS" ? true : preference.smsEnabled,
      pushEnabled: input.channel === "PUSH" ? true : preference.pushEnabled
    };
    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: NotificationType.SYSTEM,
        title: preview.title,
        body: preview.body,
        metadata: {
          templateKey: input.templateKey,
          templateLocale: preview.locale,
          templateVariables: this.toTemplateVariablesJson(input.variables ?? {}),
          testSend: true
        }
      }
    });

    await this.prisma.notificationDelivery.createMany({
      data: this.buildDeliveryStubs(notification.id, nextPreference).filter(
        (delivery) => delivery.channel === input.channel
      )
    });

    const created = await this.prisma.notification.findUniqueOrThrow({
      where: { id: notification.id },
      include: {
        deliveries: {
          orderBy: { createdAt: "asc" }
        }
      }
    });

    await this.auditService.record({
      actorUserId: input.actorUserId ?? input.userId,
      action: "NOTIFICATION_TEMPLATE_TEST_SENT",
      targetType: "Notification",
      targetId: notification.id,
      metadata: {
        channel: input.channel,
        locale: preview.locale,
        templateKey: input.templateKey,
        deliveryAttempts: created.deliveries.length
      }
    });

    return {
      notification: this.toPublicNotification(created),
      preview
    };
  }

  async listTemplateTestSends(filters: TemplateTestSendFilters = {}) {
    const channel = this.parseChannel(filters.channel);
    const status = this.parseDeliveryStatus(filters.status);
    const take = this.parseTake(filters.take, 20);
    const templateKey = this.parseTemplateKey(filters.templateKey);
    const deliveryWhere: Prisma.NotificationDeliveryWhereInput = {
      ...(channel ? { channel } : {}),
      ...(status ? { status } : {})
    };
    const notifications = await this.prisma.notification.findMany({
      where: {
        AND: [
          {
            metadata: {
              path: ["testSend"],
              equals: true
            }
          },
          ...(templateKey
            ? [
                {
                  metadata: {
                    path: ["templateKey"],
                    equals: templateKey
                  }
                }
              ]
            : []),
          ...(channel || status
            ? [
                {
                  deliveries: {
                    some: deliveryWhere
                  }
                }
              ]
            : [])
        ]
      },
      include: {
        deliveries: {
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: { createdAt: "desc" },
      take
    });

    return {
      notifications: notifications.map((notification) => this.toPublicNotification(notification)),
      history: notifications.map((notification) => this.toTemplateTestSendHistoryItem(notification)),
      exportColumns: ["createdAt", "templateKey", "templateLocale", "deliveryStatus", "title", "body", "notificationId"]
    };
  }

  async listTemplateVersions(filters: TemplateVersionFilters = {}) {
    const channel = this.parseChannel(filters.channel);
    const status = this.parseTemplateVersionStatus(filters.status);
    const templateKey = this.parseTemplateKey(filters.templateKey);
    const take = this.parseTake(filters.take, 25);
    const locale = filters.locale?.trim();

    const versions = await this.prisma.notificationTemplateVersion.findMany({
      where: {
        ...(channel ? { channel } : {}),
        ...(locale ? { locale } : {}),
        ...(status ? { status } : {}),
        ...(templateKey ? { templateKey } : {})
      },
      orderBy: [
        { createdAt: "desc" },
        { version: "desc" }
      ],
      take
    });

    return {
      versions: versions.map((version) => this.toPublicTemplateVersion(version))
    };
  }

  async createTemplateVersion(input: {
    actorUserId: string;
    body: string;
    channel: NotificationChannel;
    locale?: string;
    templateKey: NotificationTemplateKey;
    title: string;
  }) {
    const locale = input.locale?.trim() || "en-NG";
    const latest = await this.prisma.notificationTemplateVersion.aggregate({
      _max: { version: true },
      where: {
        channel: input.channel,
        locale,
        templateKey: input.templateKey
      }
    });
    const versionNumber = (latest._max.version ?? 0) + 1;
    const version = await this.prisma.notificationTemplateVersion.create({
      data: {
        body: input.body,
        channel: input.channel,
        createdById: input.actorUserId,
        locale,
        status: NotificationTemplateVersionStatus.DRAFT,
        templateKey: input.templateKey,
        title: input.title,
        version: versionNumber
      }
    });

    await this.auditService.record({
      actorUserId: input.actorUserId,
      action: "NOTIFICATION_TEMPLATE_DRAFT_CREATED",
      targetType: "NotificationTemplateVersion",
      targetId: version.id,
      metadata: {
        channel: input.channel,
        locale,
        templateKey: input.templateKey,
        version: versionNumber
      }
    });

    return {
      version: this.toPublicTemplateVersion(version)
    };
  }

  async approveTemplateVersion(versionId: string, actorUserId: string) {
    const existing = await this.prisma.notificationTemplateVersion.findUnique({
      where: { id: versionId }
    });
    if (!existing) {
      throw new NotFoundException("Notification template version not found.");
    }

    const version = await this.prisma.notificationTemplateVersion.update({
      where: { id: versionId },
      data: {
        approvedAt: existing.approvedAt ?? new Date(),
        approvedById: existing.approvedById ?? actorUserId,
        status: NotificationTemplateVersionStatus.APPROVED
      }
    });

    await this.auditService.record({
      actorUserId,
      action: "NOTIFICATION_TEMPLATE_APPROVED",
      targetType: "NotificationTemplateVersion",
      targetId: version.id,
      metadata: {
        channel: version.channel,
        locale: version.locale,
        templateKey: version.templateKey,
        version: version.version
      }
    });

    return {
      version: this.toPublicTemplateVersion(version)
    };
  }

  async diffTemplateVersion(versionId: string, againstId?: string) {
    const source = await this.prisma.notificationTemplateVersion.findUnique({
      where: { id: versionId }
    });
    if (!source) {
      throw new NotFoundException("Notification template version not found.");
    }

    const target = againstId
      ? await this.prisma.notificationTemplateVersion.findUnique({ where: { id: againstId } })
      : await this.prisma.notificationTemplateVersion.findFirst({
          where: {
            channel: source.channel,
            locale: source.locale,
            status: NotificationTemplateVersionStatus.APPROVED,
            templateKey: source.templateKey,
            id: { not: source.id }
          },
          orderBy: [
            { version: "desc" },
            { approvedAt: "desc" }
          ]
        });

    if (againstId && !target) {
      throw new NotFoundException("Comparison notification template version not found.");
    }

    return {
      source: this.toPublicTemplateVersion(source),
      target: target ? this.toPublicTemplateVersion(target) : null,
      changes: {
        titleChanged: source.title !== (target?.title ?? null),
        bodyChanged: source.body !== (target?.body ?? null),
        sourceTitle: source.title,
        targetTitle: target?.title ?? null,
        sourceBody: source.body,
        targetBody: target?.body ?? null
      }
    };
  }

  async createRollbackDraft(versionId: string, actorUserId: string) {
    const source = await this.prisma.notificationTemplateVersion.findUnique({
      where: { id: versionId }
    });
    if (!source) {
      throw new NotFoundException("Notification template version not found.");
    }

    const latest = await this.prisma.notificationTemplateVersion.aggregate({
      _max: { version: true },
      where: {
        channel: source.channel,
        locale: source.locale,
        templateKey: source.templateKey
      }
    });
    const versionNumber = (latest._max.version ?? 0) + 1;
    const rollbackDraft = await this.prisma.notificationTemplateVersion.create({
      data: {
        body: source.body,
        channel: source.channel,
        createdById: actorUserId,
        locale: source.locale,
        status: NotificationTemplateVersionStatus.DRAFT,
        templateKey: source.templateKey,
        title: source.title,
        version: versionNumber
      }
    });

    await this.auditService.record({
      actorUserId,
      action: "NOTIFICATION_TEMPLATE_ROLLBACK_DRAFT_CREATED",
      targetType: "NotificationTemplateVersion",
      targetId: rollbackDraft.id,
      metadata: {
        channel: source.channel,
        locale: source.locale,
        restoredFromVersion: source.version,
        restoredFromVersionId: source.id,
        templateKey: source.templateKey,
        version: rollbackDraft.version
      }
    });

    return {
      version: this.toPublicTemplateVersion(rollbackDraft)
    };
  }

  private renderTemplatePreview(input: {
    channel: NotificationChannel;
    templateKey: NotificationTemplateKey;
    variables?: Record<string, string | number | boolean | null | undefined>;
    locale?: string;
  }) {
    const locale = input.locale ?? "en-NG";
    return this.renderTemplate({
      channel: input.channel,
      key: input.templateKey,
      locale,
      variables: input.variables
    }).then((rendered) => ({
      key: input.templateKey,
      locale,
      channel: input.channel,
      title: rendered.title,
      body: rendered.body
    }));
  }

  async getPreference(userId: string) {
    const preference = await this.ensurePreference(userId);
    return {
      preference: this.toPublicPreference(preference)
    };
  }

  async updatePreference(
    userId: string,
    input: {
      emailEnabled?: boolean;
      inAppEnabled?: boolean;
      pushEnabled?: boolean;
      smsEnabled?: boolean;
    }
  ) {
    await this.ensurePreference(userId);
    const preference = await this.prisma.notificationPreference.update({
      where: { userId },
      data: {
        emailEnabled: input.emailEnabled,
        inAppEnabled: input.inAppEnabled,
        pushEnabled: input.pushEnabled,
        smsEnabled: input.smsEnabled
      }
    });

    return {
      preference: this.toPublicPreference(preference)
    };
  }

  async listMine(userId: string, filters: NotificationFilters = {}) {
    const type = this.parseNotificationType(filters.type);
    const status = this.parseStatus(filters.status);
    const take = this.parseTake(filters.take, 50);
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(type ? { type } : {}),
      ...(status === "read" ? { readAt: { not: null } } : {}),
      ...(status === "unread" ? { readAt: null } : {})
    };

    const [notifications, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        include: {
          deliveries: {
            orderBy: { createdAt: "asc" }
          }
        },
        orderBy: { createdAt: "desc" },
        take
      }),
      this.prisma.notification.count({
        where: {
          userId,
          readAt: null
        }
      })
    ]);

    return {
      notifications: notifications.map((notification) => this.toPublicNotification(notification)),
      unreadCount
    };
  }

  async listDeliveries(filters: DeliveryFilters = {}) {
    const channel = this.parseChannel(filters.channel);
    const status = this.parseDeliveryStatus(filters.status);
    const take = this.parseTake(filters.take, 50);
    const where: Prisma.NotificationDeliveryWhereInput = {
      ...(channel ? { channel } : {}),
      ...(status ? { status } : {})
    };

    const [deliveries, groupedMetrics] = await Promise.all([
      this.prisma.notificationDelivery.findMany({
        where,
        include: {
          notification: {
            include: {
              user: {
                select: {
                  email: true,
                  firstName: true,
                  id: true,
                  lastName: true
                }
              }
            }
          }
        },
        orderBy: { createdAt: "desc" },
        take
      }),
      this.prisma.notificationDelivery.groupBy({
        by: ["status"],
        _count: { _all: true }
      })
    ]);

    const metrics = {
      queued: 0,
      skipped: 0,
      sent: 0,
      failed: 0,
      total: 0
    };
    groupedMetrics.forEach((metric) => {
      const count = metric._count._all;
      metrics.total += count;
      if (metric.status === NotificationDeliveryStatus.QUEUED) {
        metrics.queued = count;
      }
      if (metric.status === NotificationDeliveryStatus.SKIPPED) {
        metrics.skipped = count;
      }
      if (metric.status === NotificationDeliveryStatus.SENT) {
        metrics.sent = count;
      }
      if (metric.status === NotificationDeliveryStatus.FAILED) {
        metrics.failed = count;
      }
    });

    return {
      deliveries: deliveries.map((delivery) => this.toPublicDeliveryAttempt(delivery)),
      metrics
    };
  }

  async retryDelivery(deliveryId: string) {
    const existing = await this.prisma.notificationDelivery.findUnique({
      where: { id: deliveryId }
    });
    if (!existing) {
      throw new NotFoundException("Notification delivery attempt not found.");
    }
    if (existing.status !== NotificationDeliveryStatus.FAILED) {
      throw new BadRequestException("Only failed delivery attempts can be retried.");
    }

    const delivery = await this.prisma.notificationDelivery.update({
      where: { id: deliveryId },
      data: {
        status: NotificationDeliveryStatus.QUEUED,
        attemptedAt: null,
        errorMessage: null,
        provider: null,
        providerRef: null
      },
      include: {
        notification: {
          include: {
            user: {
              select: {
                email: true,
                firstName: true,
                id: true,
                lastName: true
              }
            }
          }
        }
      }
    });

    return {
      delivery: this.toPublicDeliveryAttempt(delivery)
    };
  }

  async markRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId }
    });
    if (!notification) {
      throw new NotFoundException("Notification not found.");
    }
    if (notification.userId !== userId) {
      throw new ForbiddenException("Cannot read another user's notification.");
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      include: {
        deliveries: {
          orderBy: { createdAt: "asc" }
        }
      },
      data: {
        readAt: notification.readAt ?? new Date()
      }
    });

    return {
      notification: this.toPublicNotification(updated)
    };
  }

  private toPublicNotification(notification: {
    id: string;
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    deliveries?: Array<{
      id: string;
      channel: NotificationChannel;
      status: NotificationDeliveryStatus;
      provider: string | null;
      providerRef: string | null;
      errorMessage: string | null;
      attemptedAt: Date | null;
      createdAt: Date;
    }>;
    readAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: notification.id,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      deliveries: (notification.deliveries ?? []).map((delivery) => ({
        id: delivery.id,
        channel: delivery.channel,
        status: delivery.status,
        provider: delivery.provider,
        providerRef: delivery.providerRef,
        errorMessage: delivery.errorMessage,
        attemptedAt: delivery.attemptedAt?.toISOString() ?? null,
        createdAt: delivery.createdAt.toISOString()
      })),
      readAt: notification.readAt?.toISOString() ?? null,
      createdAt: notification.createdAt.toISOString()
    };
  }

  private toTemplateTestSendHistoryItem(notification: {
    id: string;
    title: string;
    body: string;
    metadata: Prisma.JsonValue;
    deliveries?: Array<{
      id: string;
      channel: NotificationChannel;
      status: NotificationDeliveryStatus;
      provider: string | null;
      providerRef: string | null;
      errorMessage: string | null;
      attemptedAt: Date | null;
      createdAt: Date;
    }>;
    readAt: Date | null;
    createdAt: Date;
  }) {
    const metadata = this.toRecord(notification.metadata);
    const templateKey =
      typeof metadata.templateKey === "string" &&
      notificationTemplateKeys.includes(metadata.templateKey as NotificationTemplateKey)
        ? metadata.templateKey
        : null;
    const templateLocale = typeof metadata.templateLocale === "string" ? metadata.templateLocale : null;
    const publicNotification = this.toPublicNotification({
      ...notification,
      userId: "",
      type: NotificationType.SYSTEM
    });

    return {
      id: notification.id,
      title: notification.title,
      body: notification.body,
      createdAt: notification.createdAt.toISOString(),
      templateKey,
      templateLocale,
      deliveries: publicNotification.deliveries
    };
  }

  private toPublicTemplateVersion(version: {
    id: string;
    templateKey: string;
    locale: string;
    channel: NotificationChannel;
    title: string;
    body: string;
    status: NotificationTemplateVersionStatus;
    version: number;
    createdById: string;
    approvedById: string | null;
    approvedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: version.id,
      templateKey: version.templateKey as NotificationTemplateKey,
      locale: version.locale,
      channel: version.channel,
      title: version.title,
      body: version.body,
      status: version.status,
      version: version.version,
      createdById: version.createdById,
      approvedById: version.approvedById,
      approvedAt: version.approvedAt?.toISOString() ?? null,
      createdAt: version.createdAt.toISOString(),
      updatedAt: version.updatedAt.toISOString()
    };
  }

  private async renderTemplate(input: {
    channel?: NotificationChannel;
    key: NotificationTemplateKey;
    locale?: string;
    variables?: Record<string, string | number | boolean | null | undefined>;
  }) {
    const locale = input.locale ?? "en-NG";
    const approvedVersion = input.channel
      ? await this.prisma.notificationTemplateVersion.findFirst({
          where: {
            channel: input.channel,
            locale,
            status: NotificationTemplateVersionStatus.APPROVED,
            templateKey: input.key
          },
          orderBy: [
            { version: "desc" },
            { approvedAt: "desc" }
          ]
        })
      : null;

    const copy = approvedVersion
      ? { body: approvedVersion.body, title: approvedVersion.title }
      : this.templateService.render(input);

    return {
      body: this.interpolate(copy.body, input.variables ?? {}),
      title: this.interpolate(copy.title, input.variables ?? {})
    };
  }

  private interpolate(template: string, variables: Record<string, string | number | boolean | null | undefined>) {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const value = variables[key];
      return value === undefined || value === null ? "" : String(value);
    });
  }

  private toTemplateVariablesJson(
    variables: Record<string, string | number | boolean | null | undefined>
  ): Prisma.InputJsonObject {
    const result = Object.entries(variables).reduce<Record<string, string | number | boolean | null>>((next, [key, value]) => {
      if (value !== undefined) {
        next[key] = value;
      }
      return next;
    }, {});
    return result as Prisma.InputJsonObject;
  }

  private toRecord(value: Prisma.JsonValue): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }
    return value as Record<string, unknown>;
  }

  private toPublicDeliveryAttempt(delivery: {
    id: string;
    channel: NotificationChannel;
    status: NotificationDeliveryStatus;
    provider: string | null;
    providerRef: string | null;
    errorMessage: string | null;
    attemptedAt: Date | null;
    createdAt: Date;
    notification: {
      id: string;
      type: NotificationType;
      title: string;
      createdAt: Date;
      user: {
        email: string;
        firstName: string;
        id: string;
        lastName: string;
      };
    };
  }) {
    return {
      id: delivery.id,
      channel: delivery.channel,
      status: delivery.status,
      provider: delivery.provider,
      providerRef: delivery.providerRef,
      errorMessage: delivery.errorMessage,
      attemptedAt: delivery.attemptedAt?.toISOString() ?? null,
      createdAt: delivery.createdAt.toISOString(),
      notification: {
        id: delivery.notification.id,
        type: delivery.notification.type,
        title: delivery.notification.title,
        createdAt: delivery.notification.createdAt.toISOString()
      },
      user: {
        id: delivery.notification.user.id,
        email: delivery.notification.user.email,
        name: `${delivery.notification.user.firstName} ${delivery.notification.user.lastName}`.trim()
      }
    };
  }

  private async ensurePreference(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId },
      update: {}
    });
  }

  private buildDeliveryStubs(
    notificationId: string,
    preference: Pick<NotificationPreference, "emailEnabled" | "inAppEnabled" | "pushEnabled" | "smsEnabled">
  ) {
    return [
      this.deliveryStub(notificationId, "IN_APP", preference.inAppEnabled),
      this.deliveryStub(notificationId, "EMAIL", preference.emailEnabled),
      this.deliveryStub(notificationId, "SMS", preference.smsEnabled),
      this.deliveryStub(notificationId, "PUSH", preference.pushEnabled)
    ];
  }

  private deliveryStub(
    notificationId: string,
    channel: NotificationChannel,
    enabled: boolean
  ) {
    const provider = enabled ? this.deliveryConfig.getProviderName(channel) : null;
    return {
      notificationId,
      channel,
      status: enabled && provider ? NotificationDeliveryStatus.QUEUED : NotificationDeliveryStatus.SKIPPED,
      provider,
      attemptedAt: enabled && provider ? new Date() : null,
      errorMessage: enabled && !provider ? `${channel} provider is disabled.` : null
    };
  }

  private toPublicPreference(preference: NotificationPreference) {
    return {
      inAppEnabled: preference.inAppEnabled,
      emailEnabled: preference.emailEnabled,
      smsEnabled: preference.smsEnabled,
      pushEnabled: preference.pushEnabled,
      createdAt: preference.createdAt.toISOString(),
      updatedAt: preference.updatedAt.toISOString()
    };
  }

  private parseNotificationType(type?: string): NotificationType | undefined {
    if (!type?.trim()) {
      return undefined;
    }

    const normalized = type.trim();
    if (!Object.values(NotificationType).includes(normalized as NotificationType)) {
      throw new BadRequestException("Unsupported notification type filter.");
    }

    return normalized as NotificationType;
  }

  private parseChannel(channel?: string): NotificationChannel | undefined {
    if (!channel?.trim()) {
      return undefined;
    }

    const normalized = channel.trim();
    if (!Object.values(NotificationChannel).includes(normalized as NotificationChannel)) {
      throw new BadRequestException("Unsupported notification delivery channel filter.");
    }

    return normalized as NotificationChannel;
  }

  private parseDeliveryStatus(status?: string): NotificationDeliveryStatus | undefined {
    if (!status?.trim()) {
      return undefined;
    }

    const normalized = status.trim();
    if (!Object.values(NotificationDeliveryStatus).includes(normalized as NotificationDeliveryStatus)) {
      throw new BadRequestException("Unsupported notification delivery status filter.");
    }

    return normalized as NotificationDeliveryStatus;
  }

  private parseTemplateKey(templateKey?: string): NotificationTemplateKey | undefined {
    if (!templateKey?.trim()) {
      return undefined;
    }

    const normalized = templateKey.trim();
    if (!notificationTemplateKeys.includes(normalized as NotificationTemplateKey)) {
      throw new BadRequestException("Unsupported notification template key filter.");
    }

    return normalized as NotificationTemplateKey;
  }

  private parseTemplateVersionStatus(status?: string): NotificationTemplateVersionStatus | undefined {
    if (!status?.trim()) {
      return undefined;
    }

    const normalized = status.trim();
    if (!Object.values(NotificationTemplateVersionStatus).includes(normalized as NotificationTemplateVersionStatus)) {
      throw new BadRequestException("Unsupported notification template version status filter.");
    }

    return normalized as NotificationTemplateVersionStatus;
  }

  private parseStatus(status?: string): "read" | "unread" | undefined {
    if (!status?.trim()) {
      return undefined;
    }

    const normalized = status.trim().toLowerCase();
    if (normalized === "read" || normalized === "unread") {
      return normalized;
    }

    throw new BadRequestException("Notification status filter must be read or unread.");
  }

  private parseTake(take: string | undefined, fallback: number) {
    if (!take?.trim()) {
      return fallback;
    }

    const parsed = Number(take);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new BadRequestException("The take filter must be a positive integer.");
    }

    return Math.min(parsed, 100);
  }
}
