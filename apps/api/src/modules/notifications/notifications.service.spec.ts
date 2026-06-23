import { BadRequestException } from "@nestjs/common";
import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType
} from "@prisma/client";
import { NotificationsService } from "./notifications.service";

const deliveryConfig = {
  getProviderName: jest.fn((channel: NotificationChannel) => `${channel}_STUB`)
};
const templateService = {
  render: jest.fn(() => ({
    title: "Rendered title",
    body: "Rendered body"
  }))
};
const auditService = {
  record: jest.fn().mockResolvedValue(undefined)
};

function deliveryAttempt(overrides: Record<string, unknown> = {}) {
  return {
    id: "delivery-1",
    channel: NotificationChannel.EMAIL,
    status: NotificationDeliveryStatus.FAILED,
    provider: "EMAIL_STUB",
    providerRef: null,
    errorMessage: "Mailbox unavailable.",
    attemptedAt: new Date("2026-06-16T10:00:00.000Z"),
    createdAt: new Date("2026-06-16T09:00:00.000Z"),
    notification: {
      id: "notification-1",
      type: NotificationType.SYSTEM,
      title: "Delivery test",
      createdAt: new Date("2026-06-16T08:00:00.000Z"),
      user: {
        id: "user-1",
        email: "member@assist.local",
        firstName: "Assist NG",
        lastName: "Member"
      }
    },
    ...overrides
  };
}

describe("NotificationsService delivery operations", () => {
  it("lists delivery attempts with filters and aggregate metrics", async () => {
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([deliveryAttempt()]),
        groupBy: jest.fn().mockResolvedValue([
          { status: NotificationDeliveryStatus.QUEUED, _count: { _all: 2 } },
          { status: NotificationDeliveryStatus.SENT, _count: { _all: 3 } },
          { status: NotificationDeliveryStatus.FAILED, _count: { _all: 1 } }
        ])
      }
    };
    const service = new NotificationsService(
      auditService as never,
      deliveryConfig as never,
      templateService as never,
      prisma as never
    );

    const result = await service.listDeliveries({
      channel: "EMAIL",
      status: "FAILED",
      take: "10"
    });

    expect(prisma.notificationDelivery.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          channel: NotificationChannel.EMAIL,
          status: NotificationDeliveryStatus.FAILED
        },
        take: 10
      })
    );
    expect(result.metrics).toEqual({
      queued: 2,
      skipped: 0,
      sent: 3,
      failed: 1,
      total: 6
    });
    expect(result.deliveries[0]).toMatchObject({
      id: "delivery-1",
      channel: NotificationChannel.EMAIL,
      status: NotificationDeliveryStatus.FAILED,
      notification: {
        title: "Delivery test"
      },
      user: {
        email: "member@assist.local",
        name: "Assist NG Member"
      }
    });
  });

  it("requeues failed delivery attempts for retry", async () => {
    const prisma = {
      notificationDelivery: {
        findUnique: jest.fn().mockResolvedValue({
          id: "delivery-1",
          status: NotificationDeliveryStatus.FAILED
        }),
        update: jest.fn().mockResolvedValue(
          deliveryAttempt({
            status: NotificationDeliveryStatus.QUEUED,
            provider: null,
            providerRef: null,
            errorMessage: null,
            attemptedAt: null
          })
        )
      }
    };
    const service = new NotificationsService(
      auditService as never,
      deliveryConfig as never,
      templateService as never,
      prisma as never
    );

    const result = await service.retryDelivery("delivery-1");

    expect(prisma.notificationDelivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "delivery-1" },
        data: {
          status: NotificationDeliveryStatus.QUEUED,
          attemptedAt: null,
          errorMessage: null,
          provider: null,
          providerRef: null
        }
      })
    );
    expect(result.delivery.status).toBe(NotificationDeliveryStatus.QUEUED);
  });

  it("rejects retry for non-failed delivery attempts", async () => {
    const prisma = {
      notificationDelivery: {
        findUnique: jest.fn().mockResolvedValue({
          id: "delivery-1",
          status: NotificationDeliveryStatus.SENT
        })
      }
    };
    const service = new NotificationsService(
      auditService as never,
      deliveryConfig as never,
      templateService as never,
      prisma as never
    );

    await expect(service.retryDelivery("delivery-1")).rejects.toBeInstanceOf(BadRequestException);
  });
});
