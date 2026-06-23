# Notification Templates

Assist NG notifications use template keys for domain-generated message copy.

The API stores rendered in-app copy on the notification row, and stores template metadata so the delivery processor can re-render channel-specific copy for email, SMS, and push.

## Locale

Current supported locale:

- `en-NG`

The fallback locale is `en-NG`.

## Template Keys

- `GROUP_STARTED`
- `COMMUNITY_ENDORSEMENT_RECEIVED`
- `COMMUNITY_CONCERN_RECORDED`
- `CONTRIBUTION_PAID`
- `RECOVERY_PAYMENT_RECORDED`
- `CONTRIBUTION_GRACE_STARTED`
- `CONTRIBUTION_DEFAULT_RECORDED`
- `PAYOUT_COMPLETED`

## Metadata Stored With Templated Notifications

```json
{
  "templateKey": "GROUP_STARTED",
  "templateLocale": "en-NG",
  "templateVariables": {
    "groupName": "Assist NG Pilot Group"
  }
}
```

## Channel Rendering

- In-app notifications use the default template copy.
- SMS can use shorter channel-specific copy.
- Email and push currently fall back to default template copy unless a channel-specific variant is added.

Templates must never include raw NIN, BVN, bank statements, or sensitive identity documents.
