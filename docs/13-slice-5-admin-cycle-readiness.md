# Slice 5: Admin Cycle Readiness

## Goal

Make admin/web explain how an open group becomes a payable contribution cycle for members.

## Current Implementation Notes

- The backend already creates contribution cycle 1 when an eligible open group is started.
- Web admin now explains why `Start group` is blocked or available.
- Web admin now states that starting an eligible group activates it and creates contribution cycle 1.
- When a selected group has no cycles, web admin shows a readiness panel instead of only `0`.
- Readiness states cover:
  - no group selected
  - group not open
  - fewer than two members
  - signed-in admin is not a group member/admin
  - open group ready to start
  - active group with no cycle after refresh

## Smoke Result

- Live smoke used `Assist NG Pilot Group`.
- Before start: status `OPEN`, member count `2`.
- `POST /api/groups/:id/start` returned `CREATE_CONTRIBUTION_CYCLES`.
- `GET /api/groups/:id/cycles` returned cycle count `1`.
- First cycle state is `COLLECTING`.
