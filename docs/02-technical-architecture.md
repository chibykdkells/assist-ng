# Technical Architecture

## Recommended Architecture

Assist NG should use one shared backend for web and mobile.

Backend responsibilities:

- Users
- Authentication
- Wallets
- Verification
- Groups
- Contributions
- Payouts
- Trust Score
- Cooperatives
- Notifications
- Admin controls
- Reports
- Audit logs

Recommended stack:

- NestJS
- PostgreSQL
- REST API
- Background jobs for contribution deadlines, grace periods, recovery attempts, notifications, and payout processing

## Frontends

Web app:

- Next.js
- Tailwind CSS
- Admin and reporting workflows

Mobile app:

- React Native / Expo
- Member-facing contribution experience

## Monorepo Structure

```text
assist/
  apps/
    api/
    web/
    mobile/
  packages/
    shared/
    ui/
    config/
  docs/
```

## Shared Packages

`packages/shared` should contain:

- API DTO types
- Enums
- Validation schemas
- Shared constants
- Error codes

`packages/ui` should contain:

- Brand tokens
- Typography tokens
- Button styles
- Form styles
- Status badges
- Empty states
- Error states
- Success states

`packages/config` should contain:

- ESLint config
- TypeScript config
- Environment validation
- Test config

## External Integrations

Wallet provider:

- Fintava
- Loma infrastructure

Financial profile:

- Mono account connection
- Mono bank ownership verification
- Mono statement analysis
- Mono debit mandate for Premium Trust groups

Messaging:

- SMS provider
- Email provider
- Push notification provider

## Security And Privacy

Sensitive values:

- BVN is session-only
- NIN is session-only
- Raw bank statements are never stored
- Selfie storage must use restricted access and lifecycle policy

Required controls:

- Role-based access control
- Immutable audit logging
- Idempotency keys for payment, debit, and payout endpoints
- Consent records with terms version
- Environment-specific secrets
- Server-side authorization on every admin endpoint

## Environments

Development:

- Local PostgreSQL
- Mock wallet provider
- Mock SMS/email provider
- Seed data

Staging:

- Staging database
- Sandbox integrations
- QA seed users

Production:

- Managed PostgreSQL
- Production wallet and Mono credentials
- Monitoring
- Backups
- Audit log retention
