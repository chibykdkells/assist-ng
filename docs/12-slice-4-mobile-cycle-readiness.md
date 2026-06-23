# Slice 4: Mobile Contribution Readiness

## Goal

Make newly joined members understand why no contribution payment is available yet, and what needs to happen before they can pay.

## Current Implementation Notes

- Mobile now treats `COLLECTING`, `GRACE`, `NEEDS_ATTENTION`, and `READY_TO_PAY` as current contribution-cycle states.
- When no payable/current cycle exists, the mobile app shows a readiness panel instead of a generic empty message.
- Readiness states cover:
  - no selected group
  - member has not joined
  - group is still open and waiting for admin start
  - group is draft
  - active group has no cycle yet
  - historical cycles exist but none are collecting
- The readiness panel shows group status, membership status, cycle count, and the next action.

## Smoke Result

- Live API check against `Assist NG Pilot Group` confirmed a joined member with group status `OPEN`, `cycleCount = 0`, and no active cycle states.
- Mobile readiness state for that case points to `Admin starts group`.
