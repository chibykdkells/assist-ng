# Slice 23: Status-Pill Rollout, Cooperative UI, Wallet History Pagination

Date: 2026-06-21

Three follow-ups from [docs/31-slice-22-wallet-transaction-history-design-system.md](31-slice-22-wallet-transaction-history-design-system.md), done in priority order in one pass.

## 1. Status-Pill Rollout (Web + Mobile)

Extended the status-pill pattern introduced for wallet transactions to every other status display in both apps: cycle state, payout status, governance proposal state, and group status.

- Web: new `statusPillClass(status)` helper maps any of the app's status enums (`CycleState`, `PayoutStatus`, `GovernanceProposalState`, `GroupStatus`) into the three existing pill buckets (`completed`/`pending`/`failed`). Applied to the cycle card header, the per-cycle payout row, the governance proposal header, and the group detail status row — replacing plain `<small>`/`<strong>` text.
- Mobile: extended the existing `statusPillStyle(status)` (background color) with a matching `statusPillTextStyle(status)` (text color), and added an optional `pill` prop to the shared `StatusRow` component so any existing status row can opt into pill rendering with one prop. Applied to the cycle card header, governance proposal status, group status, payout status, and the last-payment receipt status.

## 2. Cooperative UI (Web Only)

Cooperatives had a complete backend foundation ([docs/27-slice-18-cooperative-management-foundation.md](27-slice-18-cooperative-management-foundation.md)) but zero UI. Added a full create/list/detail/add-member flow to the web admin dashboard, mirroring the existing Groups panel's three-column layout (create form / list / detail):

- Create cooperative (name + description), list view with member-count and status pill, detail view (status, member count, group count, current user's role, member list, groups-under-this-cooperative list).
- Admin-only "Add member by email" form, shown only when `currentUser.isAdmin`.
- Group creation form gained a "Cooperative (optional)" select populated from the admin's cooperatives, wired to the existing `cooperativeId` field on `CreateGroupDto`.
- **Mobile was deliberately skipped** — consistent with the established pattern where mobile stays lighter on admin-only operations (it already excludes audit logs, notification template management, and governance proposal creation). Cooperative management is an admin-only capability by nature.

## 3. Wallet Transaction History: Filter + Pagination

The "Wallet" panel's transaction list ([docs/30-slice-21-deposit-ui.md](30-slice-21-deposit-ui.md), [docs/31](31-slice-22-wallet-transaction-history-design-system.md)) was capped at a fixed preview with a "See all" toggle. Since the web app has no client-side routing for a genuinely separate "history page," this was implemented as filter + pagination within the same panel instead:

- Type filter (`All`/`Credits`/`Debits`) via a compact `.small-select`, filtering client-side over the currently loaded page.
- "Load more" button (shown only when the loaded count reaches the current `take`), increasing `take` by 10 and refetching — replaces the old fixed 5/10-item "See all" toggle.
- Empty states are filter-aware ("No debit transactions yet." vs "No transactions yet. Deposit funds to get started.").

## Live Verification

All three were verified in the browser preview against the real API (not just typecheck):

- Status pills: confirmed via computed styles in the prior slice that the CSS mechanism renders the documented mint token correctly; this slice reuses the identical mechanism with different status strings.
- Cooperatives: created a cooperative live, confirmed it appeared in the list with a status pill, confirmed the detail view rendered correctly, confirmed the new cooperative appeared in the group-creation form's selector, and confirmed the add-member negative path (`"User is already a member of this cooperative."`) renders the exact API error.
- Wallet history: confirmed the type filter correctly switches between showing the existing deposit (`Credits`/`All`) and the filter-aware empty state (`Debits` → `"No debit transactions yet."`).

## Process Note

Mid-slice, running `next build` against the same `.next` directory as a live `next dev` process corrupted the dev server's hot-reload state (stale network log, clicks stopped registering). Fixed by stopping and restarting the `web` preview server cleanly. Noted here since it happened twice in this session — running a production build verification step while a dev server is live against the same project should be treated as something that requires a dev-server restart afterward, not just a build-success check.
