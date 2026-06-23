# Slice 8: Contribution Cycle Rollover

## Goal

Keep active rotational groups moving after a completed payout by creating the next contribution cycle automatically.

## Current Implementation Notes

- `POST /api/cycles/:cycleId/payouts/process` now marks the paid cycle as `PAID` and rolls the group forward.
- If more active members are waiting for payout, the API creates the next `COLLECTING` cycle.
- The next recipient follows active member join order.
- The next due date follows group frequency: daily adds 1 day, weekly adds 7 days, monthly adds 30 days.
- When the last active member has received payout, the group moves to `COMPLETED` and no next cycle is created.
- Rollover actions are recorded with immutable audit action `CYCLE_ROLLED_OVER`.
- Shared payout response types now include `nextCycle` and `nextStep`.
- Admin web payout notices now say whether the next cycle was opened or the group completed.
- Mobile now prefers an active/current cycle over an older `PAID` cycle, so members see the new cycle after rollover.

## Checks

- `npm.cmd run prisma:generate -w @assist/api`
- `npm.cmd run prisma:migrate -w @assist/api`
- `npm.cmd run typecheck -w @assist/shared`
- `npm.cmd run typecheck -w @assist/api`
- `npm.cmd run typecheck -w @assist/web`
- `npm.cmd run typecheck` from `apps/mobile`
- `npm.cmd run build -w @assist/api`
- `npm.cmd run build -w @assist/web`

## Runtime Notes

- API restarted on port `3007`.
- Web dev process remains on port `3001`.
- Expo/Metro process remains on port `8081`.
