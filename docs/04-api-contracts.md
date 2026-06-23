# API Contracts

All API responses should use a consistent envelope:

```json
{
  "data": {},
  "meta": {},
  "error": null
}
```

Errors should use:

```json
{
  "data": null,
  "meta": {},
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```

## Authentication

`POST /auth/register`

- Creates a Level 0 user
- Sends email and phone verification

`POST /auth/login`

- Authenticates user
- Returns access token and refresh token

`POST /auth/verify-email`

- Verifies email token

`POST /auth/verify-phone`

- Verifies phone OTP

`POST /auth/refresh`

- Rotates access token

`GET /auth/me`

- Returns the current authenticated user

`GET /admin/overview`

- Returns initial admin dashboard metrics
- Requires `PLATFORM_ADMIN` or `COOPERATIVE_ADMIN`

## Verification And Wallet

`POST /wallets/create`

- Creates user wallet after required identity fields are supplied
- BVN and NIN must be session-only and never persisted

`GET /wallets/me`

- Returns wallet status and balance
- Requires bearer token

`POST /verifications/identity`

- Verifies NIN, BVN, and selfie
- Upgrades user to Level 1 when complete
- Requires existing wallet
- NIN and BVN are session-only and never persisted

`GET /verifications/me`

- Returns current verification status
- Requires bearer token

`POST /verifications/mono/connect`

- Starts Mono account connection flow

`POST /verifications/financial-profile`

- Runs financial profile analysis
- Stores derived metrics only
- Upgrades user to Level 2 when complete

`POST /verifications/debit-mandate`

- Captures Mono debit mandate consent for Premium Trust groups

## Groups

`POST /groups`

- Creates a contribution group
- Requires group admin role
- Accepts name, amount, frequency, member cap, visibility, collection method, trust tier, enforcement mode, and payout method

`GET /groups`

- Lists discoverable groups

`GET /groups/:id`

- Returns group details, join requirements, fee structure, recovery rules, and current membership

`POST /groups/:id/join-consent`

- Stores consent record with terms version and required references

`POST /groups/:id/join`

- Joins a group only if verification and consent requirements are satisfied

`POST /groups/:id/start`

- Starts group and locks trust tier, enforcement mode, contribution settings, and payout rules

## Contributions

`GET /groups/:id/cycles`

- Lists contribution cycles

`GET /cycles/:id`

- Returns cycle status, member payment status, recipient, and payout state

`POST /cycles/:id/contributions/pay`

- Debits member wallet for contribution
- Requires idempotency key

`POST /cycles/:id/payouts/process`

- System or authorized platform process only
- No payout until full collection
- Requires idempotency key

## Recovery

`POST /cycles/:id/recovery-attempts`

- System-only endpoint
- Recovery allowed only when member already received payout, consented to Mono debit mandate, and grace periods expired

`GET /users/me/recovery-attempts`

- Lists member recovery attempts

## ATS

`GET /users/me/assist-score`

- Returns user ATS score, confidence, verification tier, and component breakdown

`GET /admin/users/:id/assist-score`

- Admin view of a user's ATS details

`POST /internal/assist-score/recalculate`

- Internal job endpoint for recalculation

## Governance

`POST /groups/:id/proposals`

- Creates order-change or exceptional-exit proposal

`POST /proposals/:id/votes`

- Casts member vote

`GET /groups/:id/proposals`

- Lists proposals

## Admin

`GET /admin/reports`

- Returns operational reports

`GET /admin/audit-logs`

- Returns immutable audit logs

`POST /admin/config/fees`

- Configures platform fees

`POST /admin/config/trust-tiers`

- Configures trust tier rules

`POST /admin/config/enforcement-modes`

- Configures enforcement mode rules
