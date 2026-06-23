# Slice 10: Group Admin Fees

## Goal

Let group admins set an admin fee per member when creating a contribution group.

## Current Implementation Notes

- Group creation now accepts `adminFeeEnabled` and `adminFeeAmount`.
- Group admins set only whether there is an admin fee and how much it is.
- Each member chooses how to pay the admin fee while joining:
  - `TOP_UP` means the member pays the admin fee together with their contribution in cycle 1.
  - `DEDUCT_FROM_PAYOUT` means the member pays only the contribution amount, and their own admin fee is deducted from their collection turn.
- Contribution cycles store whether a fee applies, the fee amount, the cycle's fee collection summary, and total admin fee for that cycle.
- Admin fees last until every member has collected in the current round.
- A later round can use a different amount or turn the admin fee off.
- Cycle 1 creation and cycle rollover both use the same fee-aware calculation.
- Admin web exposes admin fee on/off and amount in group creation.
- Mobile join consent asks members how they want to pay the admin fee.
- Admin web and mobile show admin fee details in group and cycle views.
- Platform fee calculation is still the existing 1% of the contribution total. The platform-fee requirement was left incomplete in the product request, so this slice does not change it.

## Checks

- `npm.cmd run prisma:migrate -w @assist/api`
- `npm.cmd run typecheck -w @assist/shared`
- `npm.cmd run typecheck -w @assist/api`
- `npm.cmd run typecheck -w @assist/web`
- `npm.cmd run typecheck` from `apps/mobile`
- `npm.cmd test -w @assist/api`
- `npm.cmd run build -w @assist/api`
- `npm.cmd run build -w @assist/web`
