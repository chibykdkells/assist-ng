# Slice 11: Mobile Admin Workspace

## Goal

Give group admins a lightweight mobile management surface while keeping the full admin operations workspace on web.

## Current Implementation Notes

- Mobile now shows an `Admin workspace` card for `GROUP_ADMIN`, `COOPERATIVE_ADMIN`, and `PLATFORM_ADMIN` users.
- The mobile admin card shows selected group status, member count, next cycle action, and admin fee rule.
- Group admins can start an eligible open group from mobile.
- The start action refreshes groups, group details, cycles, notifications, wallet, verification, and Trust Score after completion.
- Full platform/cooperative operations, audit logs, template operations, and delivery operations remain web-first.

## Copy Update

- Admin fee disabled states now read `No Admin Fee` instead of `Off`.

## Checks

- `npm.cmd run typecheck` from `apps/mobile`
- `npm.cmd run typecheck -w @assist/web`
- `npm.cmd run typecheck -w @assist/api`
- `npm.cmd test -w @assist/api`
- `npm.cmd run build -w @assist/web`
