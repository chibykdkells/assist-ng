# Slice 22: Wallet Transaction History + First Design System Pass

Date: 2026-06-21

## Outcome

Reviewed [ASSIST_UI_UX_DOCUMENTATION.md](../ASSIST_UI_UX_DOCUMENTATION.md) and the `sample1`-`sample5` reference screenshots (a Divest-branded fintech app) for design direction, then rebuilt the Wallet panel added in [docs/30-slice-21-deposit-ui.md](30-slice-21-deposit-ui.md) into a proper transaction history view using both. This is the first slice to apply the documented design tokens anywhere in the codebase — they existed only as a spec until now.

## Design Direction Taken

- **Color tokens** (`ASSIST_UI_UX_DOCUMENTATION.md` §2) added as CSS variables in `apps/web/app/styles.css`: `--color-primary` (`#0a2540`), `--color-success` (`#00d4b2`), `--color-attention` (`#ff9f43`), `--color-alert` (`#ff4d4d`), `--color-muted` (`#637381`), `--color-disabled-bg` (`#e0e6ed`).
- **Status pill pattern**: a small uppercase rounded-pill badge per transaction/proposal status, colored per the documented token mapping (`COMPLETED`/`SUCCEEDED`/`APPROVED`/`ACTIVE` → mint; `PENDING`/`OPEN` → orange; `FAILED`/`REJECTED`/`CANCELLED` → red). Reusable class (`.status-pill` + a lowercase status modifier) — only wired into the wallet transaction list this slice, but written generically enough to apply to governance proposal states, cycle states, etc. in a future pass.
- **Transaction row pattern** (from the Divest "Recent Transactions" list in `sample1.jpeg`/`sample5.jpeg`): icon circle (mint-tinted for credit, slate-tinted for debit) + title/timestamp + right-aligned amount and status pill, replacing the previous bare two-column text list.
- **"See all" expand toggle** (also from the Divest samples) instead of a separate page — shows 5 most recent by default, expands to the full fetched list (currently capped at the existing `take` parameter) on click.

## Web

- New CSS: `.transaction-list`, `.transaction-row`, `.transaction-icon` (+ `.credit`/`.debit`), `.transaction-details`, `.transaction-amount`, `.status-pill` (+ status modifiers), `.wallet-empty-state`.
- Wallet panel now shows a styled transaction list with the icon/pill pattern above, a "See all" toggle, and a dashed-border empty state ("No transactions yet. Deposit funds to get started.") instead of rendering nothing when there's no history.
- Live-verified in the browser: deposited as the seeded admin, confirmed via computed styles that the `completed` pill renders with the exact documented mint token (`rgba(0, 212, 178, 0.16)` background, `rgb(10, 143, 120)` text) and the credit icon carries the `credit` class correctly.

## Mobile

- `OnboardingCard` gained the same transaction list pattern using React Native `StyleSheet` equivalents of the web CSS classes (`transactionRow`, `transactionIcon` + credit/debit variants, `statusPill` with a `statusPillStyle(status)` color-mapping helper mirroring the web CSS rules).
- Mobile previously had no transaction history at all (only the deposit form from Slice 21) — `getWalletTransactions()` was added and wired into `loadDashboard()` and `onDeposit()`.
- Verified via clean mobile typecheck; no native-device screenshot verification available in this environment (same limitation as prior mobile work).

## Notes

This was scoped to the wallet view only, per the task. The design tokens and status-pill/transaction-row patterns are now established and ready to extend to governance proposal cards, cycle cards, and audit log rows in a later pass — they were deliberately written generically (CSS variables, a reusable pill class) rather than hard-coded to wallet-specific values.
