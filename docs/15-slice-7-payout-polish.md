# Slice 7: Payout Processing Polish

## Goal

Make payout completion clear to admins and members after a contribution cycle reaches `READY_TO_PAY`.

## Current Implementation Notes

- Admin web already calls `POST /api/cycles/:cycleId/payouts/process` with an idempotency key.
- Admin web now shows a payout completion notice with payout status and amount.
- Mobile now keeps `PAYOUT_PENDING` and `PAID` cycles visible in the current cycle card.
- Mobile cycle card now shows payout status, payout amount, and completion timestamp when a payout exists.
- Mobile payment button changes to `Payout completed` when the cycle is paid.

## Smoke Result

- Live payout smoke used cycle 1 in `Assist NG Pilot Group`.
- Admin payout processing returned `COMPLETED`.
- Cycle state moved to `PAID`.
- Payout amount was `NGN 9,900`.
- Member-side cycle fetch returned payout status `COMPLETED` and a completion timestamp.
