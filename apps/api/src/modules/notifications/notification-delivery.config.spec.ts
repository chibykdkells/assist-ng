import { NotificationChannel } from "@prisma/client";
import { EmailDeliveryAdapter } from "./notification-delivery.adapters";
import { NotificationDeliveryConfig } from "./notification-delivery.config";

describe("NotificationDeliveryConfig", () => {
  it("reads provider mode from environment-backed config", () => {
    const configService = {
      get: jest.fn((key: string, fallback: string) => {
        if (key === "NOTIFICATION_EMAIL_PROVIDER") {
          return "LOG";
        }

        return fallback;
      })
    };
    const config = new NotificationDeliveryConfig(configService as never);

    expect(config.getProviderName(NotificationChannel.EMAIL)).toBe("EMAIL_LOG");
  });

  it("makes adapters fail clearly when a provider is disabled", async () => {
    const config = {
      getProviderName: jest.fn(() => null)
    };
    const adapter = new EmailDeliveryAdapter(config as never);

    await expect(
      adapter.send({
        body: "Body",
        channel: NotificationChannel.EMAIL,
        notificationId: "notification-1",
        recipient: {
          email: "member@assist.local",
          firstName: "ASSIST",
          lastName: "Member",
          phone: "+2348000000001",
          userId: "user-1"
        },
        title: "Title"
      })
    ).rejects.toThrow("EMAIL delivery provider is disabled.");
  });
});
