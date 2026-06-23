# Slice 28: Reports, Compliance, and Escalation Handling

Date: 2026-06-21

## Why

Flagged as an open item across several prior slices: there was no way for any user to report a problem (fraud, a payment dispute, harassment, misconduct) or for a platform admin to triage and resolve those reports. Every other compliance-adjacent surface in this codebase (identity verification, cooperative legal verification) already follows a file → review → approve/reject pattern; reports needed the same shape.

## Schema

- New `Report` model: `reporterId`, `category` (`ReportCategory`: FRAUD / PAYMENT_DISPUTE / HARASSMENT / MISCONDUCT / OTHER), `targetType` + optional `targetId` (loose polymorphic reference, same pattern as `AuditLog`, since a report's target can be a user, group, cooperative, cycle, or transaction), `description`, `status` (`ReportStatus`: OPEN default / UNDER_REVIEW / RESOLVED / DISMISSED), `assignedToId`, `resolutionNotes`, `resolvedAt`.
- New audit actions: `REPORT_FILED`, `REPORT_ASSIGNED`, `REPORT_RESOLVED`, `REPORT_DISMISSED`.
- Migration `20260621041823_reports_module` — purely additive (new enums, new table, new enum values on the existing `AuditAction` type), so unlike Slice 25's migration this one didn't need any destructive cleanup first. Still applied via the same non-interactive `prisma migrate diff --script` → manual apply → `migrate resolve --applied` workflow, since `prisma migrate dev` cannot run in this environment.

## Backend

- `POST /api/reports` — any authenticated user files a report (description must be at least 10 characters).
- `GET /api/reports/mine` — the reporter's own report history.
- Platform-admin triage, added to the existing `AdminController` (`@Roles("PLATFORM_ADMIN")`): `GET /api/admin/reports?status=&category=`, `POST /api/admin/reports/:id/assign`, `POST /api/admin/reports/:id/resolve`.
- `assign()` only allows assigning `OPEN` reports (a second assign attempt correctly conflicts). `resolve()` allows resolving an unassigned report directly (skipping the assign step) but rejects resolving a report assigned to a *different* admin, and rejects re-resolving an already-closed report.
- Resolving notifies the reporter (`SYSTEM` notification with the resolution notes as the body).

## Web

- New "Reports & compliance" panel, visible to every signed-in user: a file-a-report form (category dropdown + description) and a "My reports" list with status pills and resolution notes once closed.
- New "Reports queue (platform admin)" panel, gated by `session.user.role === "PLATFORM_ADMIN"`: a status filter (Open / Under review / All), reporter name/email, assignee, and Assign/Resolve/Dismiss controls with an inline resolution-notes input.

## Live Verification

- `scripts/smoke-reports.sh`: validation rejects a too-short description; a valid report files correctly; the reporter sees it in their own list; a non-admin is correctly forbidden from the admin queue; the platform admin lists, assigns (and a second assign attempt correctly conflicts), resolves (and a second resolve attempt correctly conflicts), and the reporter's list reflects the resolution along with receiving the notification.
- Browser: filed a report through the live form, confirmed it appeared in both "My reports" (as the filer) and the admin queue (as the same admin user, since this seeded account plays both roles in manual testing) with the reporter's name/email. Clicked "Assign to me", confirmed the status moved to `UNDER_REVIEW` and disappeared from the Open filter, switched to the Under review filter to find it, filled resolution notes, and clicked Resolve.
- **Caught a real bug during this verification**: resolving a report only refreshed the admin queue, not "My reports" — so the reporter's own view stayed stale at `OPEN` until a full page reload, even though the underlying data was correctly `RESOLVED`. Fixed `onResolveReport` to refresh both lists in parallel, then re-verified live with a second report end to end: "My reports" now shows `RESOLVED` with the resolution notes immediately, no reload needed.

## Scope Notes

Mobile has no report-filing UI yet — this slice is web-only, consistent with reports being more naturally a desktop/admin-adjacent workflow, though a simple "report an issue" form would be a reasonable follow-up for mobile if users need to file reports from their phone rather than just being notified of outcomes.
