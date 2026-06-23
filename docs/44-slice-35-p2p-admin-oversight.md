# Slice 35: Platform Admin P2P Loans Oversight

Date: 2026-06-21

## Why

Mirrors Slice 30's cooperative oversight panel: platform admins had zero visibility into P2P lending activity platform-wide — no way to see total active loan exposure, how many agreements have defaulted, or how much money is outstanding across defaults. Each agreement was only visible to its own two parties.

## Backend

- `P2PAgreementsService#listAllForOversight(filters)`: every agreement (optionally filtered by status) with both parties' names/emails attached, plus an aggregate summary — active count + outstanding principal+interest across all `ACTIVE` agreements, and the same for `DEFAULTED` ones. This is the platform's actual credit-risk exposure number, computed directly from `totalRepayable - repaidTotal` rather than just counting agreements.
- `GET /api/admin/p2p-agreements?status=` — platform-admin only (`@Roles("PLATFORM_ADMIN")`), added to the existing `AdminController` alongside the cooperative and reports oversight endpoints.
- `P2PAgreementsModule` now exports `P2PAgreementsService` so `AdminModule` can inject it, same pattern as `CooperativesModule`/`ReportsModule`.

## Web

New "P2P loans oversight (platform admin)" panel: a status filter (All/Active/Defaulted/Completed), the exposure summary line, and a list of every agreement with lender → borrower names, principal, outstanding balance, due date, and status pill.

## Live Verification

- API: confirmed a non-admin gets `403 FORBIDDEN`; confirmed the platform admin sees the correct aggregate summary (`2 active, NGN 7,099 outstanding · 4 defaulted, NGN 8,000 outstanding` against the real test data accumulated across this session's P2P smoke tests) and that the `?status=DEFAULTED` filter returns only defaulted agreements.
- Browser: signed in as the platform admin, confirmed the panel renders the same summary and full agreement list with correct names/amounts/statuses, then switched the filter to "Defaulted" live and confirmed it correctly narrowed to exactly the 4 defaulted agreements while the summary line stayed accurate.
- Full workspace typecheck and the API Jest suite both pass.

## Process Note

Web's dev server hit the same Fast-Refresh thrashing instability documented earlier in this session (Slice 23) partway through this verification — login submissions were silently swallowed while the page kept rebuilding mid-interaction. Fixed the same way: a clean `preview_stop`/`preview_start` of the `web` server, after which the same login flow worked immediately.
