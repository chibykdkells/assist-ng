# Notification Delivery Providers

Assist NG notification delivery is currently provider-ready but not connected to live SMS, email, or push vendors.

The API writes notification records first, then creates delivery attempts per enabled channel. A background processor reads queued attempts and sends them through a channel adapter.

## Channels

- `IN_APP`
- `EMAIL`
- `SMS`
- `PUSH`

## Provider Modes

Each channel supports the same provider mode values:

- `STUB`: returns a deterministic provider reference without making a network call.
- `LOG`: marks the attempt as sent through a log-mode provider name, also without a network call.
- `DISABLED`: prevents a provider from being selected. Newly-created enabled channel attempts are skipped, and queued attempts fail if processed while the provider is disabled.

## Environment Variables

```env
NOTIFICATION_IN_APP_PROVIDER=STUB
NOTIFICATION_EMAIL_PROVIDER=STUB
NOTIFICATION_SMS_PROVIDER=STUB
NOTIFICATION_PUSH_PROVIDER=STUB
NOTIFICATION_DELIVERY_BATCH_SIZE=25
NOTIFICATION_DELIVERY_INTERVAL_MS=30000
```

Defaults are safe for local development:

- All channels default to `STUB`.
- Batch size defaults to `25` and is capped at `100`.
- Processor interval defaults to `30000` ms and is capped at `300000` ms.

## Processing Flow

1. A domain event creates an in-app notification.
2. Notification preferences decide which delivery attempts are queued or skipped.
3. The delivery processor runs every configured interval.
4. Queued attempts are sent through the configured adapter.
5. Attempts become `SENT` with provider metadata or `FAILED` with an error message.
6. Failed attempts can be retried from the admin delivery operations panel.

## Production Provider Integration

When integrating real providers, keep the same adapter contract and replace the channel-specific `STUB` implementation behind the adapter:

- Email: SMTP, SES, SendGrid, Mailgun, or another approved provider.
- SMS: Termii, Twilio, Africa's Talking, or another approved provider.
- Push: Expo push, FCM, APNs, or another approved provider.

Provider adapters must not store raw NIN, BVN, bank statements, or sensitive identity documents in provider metadata.
