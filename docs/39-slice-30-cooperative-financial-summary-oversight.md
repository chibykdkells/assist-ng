# Slice 30: Cooperative Financial Summary and Platform-Wide Oversight

Date: 2026-06-21

## Why

Per the roadmap (docs/21-roadmap-future-use-cases.md, "Cooperative Management": *"Digital cooperative administration and trust tracking beyond single rotational groups"*) and as a direct follow-up to Slices 25–27, cooperative admins and platform admins had no aggregated view of activity across a cooperative's groups. A cooperative could own several groups, but the only way to see how any of them were doing was clicking into each one individually — there was no roll-up of total contributions collected, payouts made, or how many groups were actually active versus just sitting open.

## What Changed

No schema changes — this is pure aggregation over existing data (`Group`, `ContributionCycle`, `ContributionPayment`, `Payout`), so no migration was needed.

### Backend

- `CooperativesService#computeFinancialSummary(groupIds)`: aggregates across a set of groups — group counts by status (active/completed), active cycle count (COLLECTING/GRACE/READY_TO_PAY/PAYOUT_PENDING), total `ContributionPayment` amount where `status = PAID`, total `Payout` amount where `status = COMPLETED`.
- `detail()` (`GET /api/cooperatives/:id`) now includes a `summary` field built from this aggregation across the cooperative's own groups.
- New `CooperativesService#listAllForOversight()` and `GET /api/admin/cooperatives` (platform-admin only): every cooperative regardless of verification status, each with its own financial summary — a single bird's-eye view distinct from the existing `pending-verification` compliance queue.

### Web

- The cooperative detail panel gained a "Financial summary (across all groups)" block: active/total groups, completed groups, active cycles, total collected, total paid out.
- New platform-admin-only "Cooperative oversight" panel listing every cooperative with its summary and verification-status pill in one place.

## Live Verification

- API: confirmed `GET /api/cooperatives/:id` and `GET /api/admin/cooperatives` both return zeroed summaries for cooperatives with no groups, then created a cooperative + group as the same admin user and confirmed `totalGroups` correctly became `1` (with `activeGroups: 0` since the group hadn't been started yet — `OPEN` status, not `ACTIVE`).
- Browser: reloaded and signed in as the platform admin, confirmed the new "Cooperative oversight" panel listed all 4 existing cooperatives with correct verification pills and per-cooperative summaries (including "Summary Coop" correctly showing `0/1 active groups`). Selected that cooperative and confirmed the "Financial summary" block rendered all five fields correctly in the detail panel.
- Full workspace typecheck and the API Jest suite both pass.

## Scope Notes

`activeGroups`/`completedGroups` reflect `Group.status` directly (`ACTIVE`/`COMPLETED`), not a derived calculation — a group only becomes `ACTIVE` once explicitly started via the existing start-group flow, so a cooperative with several `OPEN` (not-yet-started) groups will correctly show `0` active groups until someone starts them. This is intentional, not a bug: it reflects actual operational state rather than just "groups that exist."
