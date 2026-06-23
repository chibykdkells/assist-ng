# Slice 20: Wallet Balance Enforcement And Deposit

Date: 2026-06-20

## Outcome

Follow-up to [docs/28-slice-19-wallet-transaction-ledger.md](28-slice-19-wallet-transaction-ledger.md), which deliberately shipped without enforcement since there was no way to legitimately fund a wallet first. This slice adds that funding path and turns on enforcement.

## Backend Behavior

- New `POST /api/wallets/me/deposit` (`{ amount, idempotencyKey }`) — a mock instant deposit (simulating funding from an external bank/card), recorded as a `CREDIT` via the existing `WalletsService#recordTransaction()` ledger writer. New audit action `WALLET_DEPOSITED`.
- `cycles.service.ts#pay()` now checks the payer's wallet balance before accepting a contribution payment. No wallet → `BAD_REQUEST` ("Create a wallet before paying a contribution."). Insufficient balance → `BAD_REQUEST` with the exact shortfall (e.g. "You need NGN 1,000 but have NGN 0. Deposit funds and try again.").
- The system recovery debit path (`#attemptSystemRecoveryDebits()`, [docs/26-slice-17-system-triggered-recovery-debit.md](26-slice-17-system-triggered-recovery-debit.md)) now also checks balance before attempting. If insufficient, it records a `RecoveryAttempt` with `status: FAILED` and `failureReason` (`"No wallet"` or `"Insufficient balance"`) instead of always succeeding, and the member's cycle stays `NEEDS_ATTENTION` rather than silently resolving — this is the one behavior that wasn't previously possible to fail.
- `WalletsService#getBalance()` is the shared check used by both call sites; `recordTransaction()` itself remains a dumb ledger writer with no enforcement (CREDIT operations and admin-driven flows never need it — the wrong layer for a blanket check).

## Rollout Decision

This was explicitly flagged before shipping: turning on enforcement with no deposit UI yet means every existing test group's contribution payments would start failing through the web/mobile UI (no wallet in this system has ever been funded). Confirmed with the user to ship enforcement now regardless — deposits are reachable via the API/scripts immediately, and a deposit UI is expected in a later UI-focused pass. Until then, **paying a contribution from the web or mobile UI will fail with an insufficient-funds error** unless the member has been funded via `POST /api/wallets/me/deposit` directly.

## Live Smoke Test

`scripts/smoke-wallet-balance-enforcement.sh`: a fresh member with a `0` balance is correctly blocked from paying (`BAD_REQUEST`, exact shortfall shown); depositing `NGN 5,000` succeeds and is reflected immediately; the same payment then succeeds; the final balance is correctly `5000 - 1000 = 4000`.
