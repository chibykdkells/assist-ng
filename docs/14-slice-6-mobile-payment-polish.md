# Slice 6: Mobile Member Payment Polish

## Goal

Make the mobile member payment flow clearly refresh cycle, ATS, and notification state after a contribution payment.

## Current Implementation Notes

- Mobile already calls `POST /api/cycles/:cycleId/contributions/pay` with an idempotency key.
- After payment, mobile refreshes:
  - selected group cycles
  - the member Trust Score
  - notifications
- Mobile now stores the latest payment response and shows a compact receipt on the current cycle card.
- The receipt shows payment status, amount, and next step.
- If payment completes collection, the success message tells the member the cycle is ready for payout.

## Smoke Result

- Live smoke used joined member `mobilegroup+20260616225153@assist.local` in `Assist NG Pilot Group`.
- Cycle 1 payment returned `PAID`.
- Payment response returned next step `PROCESS_PAYOUT`.
- Cycle 1 moved to `READY_TO_PAY`.
- Latest notification is `Contribution paid`.
- Trust Score refreshed to `582`.
