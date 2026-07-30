# Assist Project Execution Pack

This repository contains the project execution documents derived from `ASSIST ATS DOCUMENTATION.pdf`.

Assist is a financial trust, contribution, and cooperative infrastructure platform. It is not a bank, lender, or savings institution. The MVP focuses on rotational contribution groups, wallet-backed collections, verification, Trust Score, governance, notifications, and admin controls.

## Documents

- [Session Notes](SESSION.md)
- [Vision And Mission](docs/00-vision-and-mission.md)
- [Master Product Specification](docs/01-master-product-spec.md)
- [Technical Architecture](docs/02-technical-architecture.md)
- [Data Model](docs/03-data-model.md)
- [API Contracts](docs/04-api-contracts.md)
- [Execution Plan](docs/05-execution-plan.md)
- [ATS And State Machines](docs/06-ats-and-state-machines.md)
- [Slice 1: Registration And Authentication](docs/07-slice-1-registration-auth.md)
- [Notification Delivery Providers](docs/08-notification-delivery-providers.md)
- [Notification Templates](docs/09-notification-templates.md)
- [Slice 8: Contribution Cycle Rollover](docs/16-slice-8-cycle-rollover.md)
- [Slice 9: Completed Group Summary](docs/17-slice-9-completed-group-summary.md)
- [Slice 10: Group Admin Fees](docs/18-slice-10-group-admin-fees.md)
- [Slice 11: Mobile Admin Workspace](docs/19-slice-11-mobile-admin-workspace.md)
- [Slice 12: User-Created Groups](docs/20-slice-12-user-created-groups.md)
- [Roadmap: Future Use Cases](docs/21-roadmap-future-use-cases.md)
- [Slice 13: Governance Payout-Order Voting](docs/22-slice-13-governance-payout-order-voting.md)
- [Slice 14: Exceptional Member Exit](docs/23-slice-14-exceptional-member-exit.md)
- [Slice 15: Enforcement Modes](docs/24-slice-15-enforcement-modes.md)
- [Slice 16: Payout Order Methods And Late-Fee Destination](docs/25-slice-16-payout-order-methods-and-late-fees.md)
- [Slice 17: System-Triggered Recovery Debit](docs/26-slice-17-system-triggered-recovery-debit.md)
- [Slice 18: Cooperative Management Foundation](docs/27-slice-18-cooperative-management-foundation.md)
- [Slice 19: Wallet Transaction Ledger](docs/28-slice-19-wallet-transaction-ledger.md)
- [Slice 20: Wallet Balance Enforcement And Deposit](docs/29-slice-20-wallet-balance-enforcement-and-deposit.md)
- [Slice 21: Deposit UI](docs/30-slice-21-deposit-ui.md)
- [Slice 22: Wallet Transaction History + First Design System Pass](docs/31-slice-22-wallet-transaction-history-design-system.md)
- [Slice 23: Status-Pill Rollout, Cooperative UI, Wallet History Pagination](docs/32-slice-23-status-pills-cooperatives-ui-wallet-history.md)
- [Slice 24: Wallet Withdrawal Flow](docs/33-slice-24-wallet-withdrawal.md)
- [Slice 25: Cooperative Legal Compliance, Invitations, Bulk Onboarding, and Scoped Audit](docs/34-slice-25-cooperative-legal-compliance-and-bulk-onboarding.md)
- [Slice 26: Cooperative Invitation Inbox (Web)](docs/35-slice-26-cooperative-invitation-inbox.md)
- [Slice 27: Mobile Cooperative UI](docs/36-slice-27-mobile-cooperative-ui.md)
- [Slice 28: Reports, Compliance, and Escalation Handling](docs/37-slice-28-reports-compliance-escalation.md)
- [Slice 29: Mobile Report Filing](docs/38-slice-29-mobile-report-filing.md)
- [Slice 30: Cooperative Financial Summary and Platform-Wide Oversight](docs/39-slice-30-cooperative-financial-summary-oversight.md)
- [Slice 31: Per-Cooperative Governance and Multi-Admin Role Management](docs/40-slice-31-cooperative-governance-multi-admin.md)
- [Slice 32: Cooperative Governance Audit Fix and Mobile Parity](docs/41-slice-32-governance-audit-fix-and-mobile-parity.md)
- [Slice 33: Peer-to-Peer Financial Agreements (Web)](docs/42-slice-33-peer-to-peer-financial-agreements.md)
- [Slice 34: P2P Assist Trust Score Integration and Mobile UI](docs/43-slice-34-p2p-ats-integration-and-mobile-ui.md)
- [Slice 35: Platform Admin P2P Loans Oversight](docs/44-slice-35-p2p-admin-oversight.md)
- [Slice 36: P2P Loan Due-Date Reminders](docs/45-slice-36-p2p-due-reminders.md)
- [Slice 37: Trade Credit (Web)](docs/46-slice-37-trade-credit.md)
- [Slice 38: P2P Borrower WhatsApp Invite](docs/47-slice-38-p2p-whatsapp-invite.md)
- [Slice 39: Trade Credit WhatsApp Invite and Assist Trust Score Rescale (0–100)](docs/48-slice-39-trade-credit-whatsapp-and-score-rescale.md)
- [Slice 40: Google Stitch Design System Discovery and Adoption](docs/49-slice-40-stitch-design-system-adoption.md)
- [Slice 41: Mobile Trust Profile Rebuild from Stitch Layout](docs/50-slice-41-mobile-trust-profile-stitch-rebuild.md)
- [Slice 42: Web Trust Profile (Desktop Reflow) and Stitch Generation Attempt](docs/51-slice-42-web-trust-profile-and-stitch-generation-attempt.md)
- [Slice 43: Web Routing, Real Signup, and PayPal-Style Page Restructure](docs/52-slice-43-web-routing-and-paypal-restructure.md)
- [Slice 44: Mobile Navigation Shell Extraction](docs/53-slice-44-mobile-navigation-shell.md)
- [Fintapay + Mono Integration Plan](docs/54-fintapay-mono-integration-plan.md)
- [Debtor Conversion Funnel](docs/55-debtor-conversion-funnel.md)
- [Business Accounts and Verification](docs/56-business-accounts-and-verification.md)

## Repository Structure

```text
apps/
  api/      NestJS backend
  web/      Next.js admin app
  mobile/   Expo member app
packages/
  shared/   Shared enums, API types, constants
  ui/       Shared design tokens
  config/   Shared configuration helpers
```

## Recommended Stack

- Backend: NestJS, PostgreSQL, REST API
- Web app: Next.js, Tailwind CSS
- Mobile app: React Native / Expo
- Monorepo layout: `apps/api`, `apps/web`, `apps/mobile`, `packages/shared`, `packages/ui`, `packages/config`

## First Commands

On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution policy blocks `npm.ps1`.

```bash
npm.cmd install
npm.cmd run typecheck
```

Start local Postgres before running migrations or the API:

```bash
.\scripts\setup-postgres.ps1 -PostgresPassword "YOUR_POSTGRES_ADMIN_PASSWORD"
npm.cmd run prisma:migrate -w @assist/api
npm.cmd run prisma:seed -w @assist/api
```

If you do not know the PostgreSQL admin password, reset it first from an elevated PowerShell:

```powershell
.\scripts\reset-postgres-admin-password.ps1 -NewPostgresPassword "NewStrongPassword123!"
```

If Docker is installed, you can use the included `docker-compose.yml` instead:

```bash
docker compose up -d postgres
```

Then start individual apps:

```bash
npm.cmd run dev -w @assist/api
npm.cmd run dev -w @assist/web -- -p 3001
```

Current local API port is forced to `3003` because older Node processes may still own `3000` and `3002` on this machine. The web app reads this from `apps/web/.env.local`:

```text
NEXT_PUBLIC_API_URL=http://localhost:3003/api
```

Mobile is scaffolded in `apps/mobile`, but its Expo dependencies are intentionally deferred until mobile screens begin. Install and run it from its folder when ready:

```bash
cd apps/mobile
npm.cmd install --no-audit
npm.cmd run dev
```

If full installation is slow, start with the first-slice workspaces:

```bash
npm.cmd install -w @assist/api -w @assist/web -w @assist/shared -w @assist/config -w @assist/ui --no-audit
```

## MVP Execution Principle

Build web, mobile, and backend side by side in thin vertical slices:

1. Registration and authentication
2. Wallet and verification
3. Group creation and joining
4. Contributions, collections, and payout tracking
5. ATS calculation and display
