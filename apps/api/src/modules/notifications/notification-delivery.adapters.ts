import { Injectable } from "@nestjs/common";
import { NotificationChannel } from "@prisma/client";
import { NotificationDeliveryConfig } from "./notification-delivery.config";

export type NotificationDeliveryInput = {
  body: string;
  channel: NotificationChannel;
  notificationId: string;
  recipient: {
    email: string;
    firstName: string;
    lastName: string;
    phone: string;
    userId: string;
  };
  title: string;
};

export type NotificationDeliveryResult = {
  provider: string;
  providerRef: string;
};

export interface NotificationDeliveryAdapter {
  readonly channel: NotificationChannel;
  send(input: NotificationDeliveryInput): Promise<NotificationDeliveryResult>;
}

@Injectable()
export class InAppDeliveryAdapter implements NotificationDeliveryAdapter {
  readonly channel = NotificationChannel.IN_APP;

  constructor(private readonly deliveryConfig: NotificationDeliveryConfig) {}

  async send(input: NotificationDeliveryInput) {
    const provider = this.resolveProvider();
    return {
      provider,
      providerRef: `in-app-${input.notificationId}`
    };
  }

  private resolveProvider() {
    const provider = this.deliveryConfig.getProviderName(this.channel);
    if (!provider) {
      throw new Error("IN_APP delivery provider is disabled.");
    }

    return provider;
  }
}

@Injectable()
export class EmailDeliveryAdapter implements NotificationDeliveryAdapter {
  readonly channel = NotificationChannel.EMAIL;

  constructor(private readonly deliveryConfig: NotificationDeliveryConfig) {}

  async send(input: NotificationDeliveryInput) {
    const provider = this.resolveProvider();
    return {
      provider,
      providerRef: `email-${input.notificationId}-${input.recipient.userId}`
    };
  }

  private resolveProvider() {
    const provider = this.deliveryConfig.getProviderName(this.channel);
    if (!provider) {
      throw new Error("EMAIL delivery provider is disabled.");
    }

    return provider;
  }
}

@Injectable()
export class SmsDeliveryAdapter implements NotificationDeliveryAdapter {
  readonly channel = NotificationChannel.SMS;

  constructor(private readonly deliveryConfig: NotificationDeliveryConfig) {}

  async send(input: NotificationDeliveryInput) {
    const provider = this.resolveProvider();
    return {
      provider,
      providerRef: `sms-${input.notificationId}-${input.recipient.userId}`
    };
  }

  private resolveProvider() {
    const provider = this.deliveryConfig.getProviderName(this.channel);
    if (!provider) {
      throw new Error("SMS delivery provider is disabled.");
    }

    return provider;
  }
}

@Injectable()
export class PushDeliveryAdapter implements NotificationDeliveryAdapter {
  readonly channel = NotificationChannel.PUSH;

  constructor(private readonly deliveryConfig: NotificationDeliveryConfig) {}

  async send(input: NotificationDeliveryInput) {
    const provider = this.resolveProvider();
    return {
      provider,
      providerRef: `push-${input.notificationId}-${input.recipient.userId}`
    };
  }

  private resolveProvider() {
    const provider = this.deliveryConfig.getProviderName(this.channel);
    if (!provider) {
      throw new Error("PUSH delivery provider is disabled.");
    }

    return provider;
  }
}
