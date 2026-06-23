import {
  NotificationChannel,
  NotificationDeliveryStatus,
  NotificationType
} from "@prisma/client";
import { EmailDeliveryAdapter, InAppDeliveryAdapter, PushDeliveryAdapter, SmsDeliveryAdapter } from "./notification-delivery.adapters";
import { NotificationDeliveryProcessor } from "./notification-delivery.processor";

const deliveryConfig = {
  getProcessorBatchSize: jest.fn(() => 25),
  getProcessorIntervalMs: jest.fn(() => 30000),
  getProviderName: jest.fn((channel: NotificationChannel) =>
    channel === NotificationChannel.IN_APP ? "ASSIST_IN_APP" : `${channel}_STUB`
  )
};
const templateService = {
  render: jest.fn(() => ({
    title: "Rendered delivery",
    body: "Rendered delivery body"
  }))
};

function queuedDelivery() {
  return {
    id: "delivery-1",
    notificationId: "notification-1",
    channel: NotificationChannel.EMAIL,
    status: NotificationDeliveryStatus.QUEUED,
    provider: "EMAIL_STUB",
    providerRef: null,
    errorMessage: null,
    attemptedAt: null,
    createdAt: new Date("2026-06-16T09:00:00.000Z"),
    notification: {
      id: "notification-1",
      type: NotificationType.SYSTEM,
      title: "Queued delivery",
      body: "A delivery waiting to be processed.",
      createdAt: new Date("2026-06-16T08:00:00.000Z"),
      user: {
        id: "user-1",
        email: "member@assist.local",
        firstName: "ASSIST",
        lastName: "Member",
        phone: "+2348000000001"
      }
    }
  };
}

describe("NotificationDeliveryProcessor", () => {
  it("sends queued deliveries through the matching adapter", async () => {
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([queuedDelivery()]),
        update: jest.fn().mockResolvedValue({})
      }
    };
    const processor = new NotificationDeliveryProcessor(
      prisma as never,
      deliveryConfig as never,
      templateService as never,
      new InAppDeliveryAdapter(deliveryConfig as never),
      new EmailDeliveryAdapter(deliveryConfig as never),
      new SmsDeliveryAdapter(deliveryConfig as never),
      new PushDeliveryAdapter(deliveryConfig as never)
    );

    const result = await processor.processQueuedDeliveries();

    expect(result).toEqual({
      processed: 1,
      sent: 1,
      failed: 0,
      skipped: 0
    });
    expect(prisma.notificationDelivery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "delivery-1" },
        data: expect.objectContaining({
          status: NotificationDeliveryStatus.SENT,
          provider: "EMAIL_STUB",
          providerRef: "email-notification-1-user-1",
          errorMessage: null
        })
      })
    );
  });

  it("reports processor busy when a run is already active", async () => {
    let resolveFindMany: (value: unknown[]) => void = () => undefined;
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockReturnValue(new Promise((resolve) => {
          resolveFindMany = resolve;
        })),
        update: jest.fn().mockResolvedValue({})
      }
    };
    const processor = new NotificationDeliveryProcessor(
      prisma as never,
      deliveryConfig as never,
      templateService as never,
      new InAppDeliveryAdapter(deliveryConfig as never),
      new EmailDeliveryAdapter(deliveryConfig as never),
      new SmsDeliveryAdapter(deliveryConfig as never),
      new PushDeliveryAdapter(deliveryConfig as never)
    );

    const firstRun = processor.processQueuedDeliveries();
    const secondRun = await processor.processQueuedDeliveries();
    resolveFindMany([]);
    await firstRun;

    expect(secondRun).toEqual({
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      reason: "PROCESSOR_BUSY"
    });
  });
});
