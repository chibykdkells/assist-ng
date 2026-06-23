# Slice 24: Wallet Withdrawal Flow

Date: 2026-06-21

## Outcome

Completes the wallet financial loop started in [docs/29-slice-20-wallet-balance-enforcement-and-deposit.md](29-slice-20-wallet-balance-enforcement-and-deposit.md): deposit existed, contribution/recovery debits existed, but there was no way to move funds back out. `WalletsService#withdraw()` mirrors `deposit()`, subject to the same balance enforcement as contribution payments — a withdrawal larger than the current balance is rejected with the exact shortfall rather than letting the balance go negative.

## Backend

- New `POST /api/wallets/me/withdraw` (`{ amount, idempotencyKey }`). Checks balance before debiting (`recordTransaction()` itself is a dumb ledger writer with no enforcement, per [docs/28](28-slice-19-wallet-transaction-ledger.md) — the check lives in `withdraw()` itself, same pattern as `cycles.service.ts#pay()`'s enforcement).
- New audit action `WALLET_WITHDRAWN`. Prisma migration `20260621024716_wallet_withdrawn_audit`.

## Web And Mobile

- Both gained a "Withdraw amount (NGN)" field + button next to the existing deposit form, wired through new `withdrawFromWallet()` client functions.
- Fixed a labeling bug found during live verification: the transaction list's title logic only distinguished "Deposit / Payout" (credit) vs "Contribution / Recovery" (debit) — a withdrawal showed up mislabeled as "Contribution / Recovery". Added `describeTransaction()` (same logic duplicated in both apps, no shared UI-string module exists yet) which infers the actual subtype from the transaction's `providerReference` prefix (`mock-deposit-`/`mock-withdrawal-`/`mock-payout-`/`mock-recovery-`, falling back to generic Credit/Contribution for anything else) — now correctly shows "Withdrawal", "Deposit", "Payout", "Recovery debit", or "Contribution".

## Live Verification

- API: `scripts/smoke-wallet-withdrawal.sh` — withdrawal at 0 balance correctly blocked; deposit of NGN 5,000 succeeds; withdrawal of NGN 2,000 within balance succeeds and debits correctly; withdrawal of NGN 9,000 against a remaining NGN 3,000 balance is correctly blocked with the exact shortfall message; final balance and full transaction history both correct.
- Web: confirmed live in the browser — clicking Withdraw correctly reduced the balance from NGN 5,000 to NGN 4,000, the success notice rendered, and the new debit appeared in transaction history. Re-verified after the label fix: the row now reads "Withdrawal" instead of the previous mislabel.

## Process Note

Continued avoiding `next build` against a live `next dev` process this slice (per the process note in [docs/32](32-slice-23-status-pills-cooperatives-ui-wallet-history.md)) — verified the web build path purely via typecheck plus the dev server's own Fast Refresh, with live browser verification for actual behavior confirmation.
