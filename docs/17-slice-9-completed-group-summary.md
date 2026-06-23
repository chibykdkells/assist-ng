# Slice 9: Completed Group Summary

## Goal

Make completed contribution groups understandable at a glance after every active member has received payout.

## Current Implementation Notes

- Group detail responses now include `cycleSummary`.
- The summary includes total cycles, paid cycles, active cycle number/state, total collected, total paid out, last completed payout time, and next action.
- Admin web shows cycle summary figures in the group detail panel.
- Mobile group detail shows the same summary beside join and membership state.
- Completed groups now show `GROUP_COMPLETED` as the next action instead of looking like a missing-cycle state.

## Naming Update

- User-facing product name is now `Assist NG`.
- User-facing `ASSIST Trust Score` labels now read `Trust Score`.
- Internal code symbols such as `AssistScoreService` remain unchanged for this slice.

## Checks

- `npm.cmd run typecheck -w @assist/shared`
- `npm.cmd run typecheck -w @assist/api`
- `npm.cmd run typecheck -w @assist/web`
- `npm.cmd run typecheck` from `apps/mobile`
- `npm.cmd test -w @assist/api`
- `npm.cmd run build -w @assist/api`
- `npm.cmd run build -w @assist/web`
