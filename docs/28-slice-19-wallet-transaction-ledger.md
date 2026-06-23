# Slice 19: Wallet Transaction Ledger

Date: 2026-06-20

## Outcome

`Wallet.balanceCached` existed since the earliest slices but was never written to anywhere — every contribution payment, payout, and recovery debit happened without touching it. [docs/03-data-model.md](03-data-model.md) documented a `wallet_transactions` table that was never built. Both gaps are closed: the wallet balance is now a real running total, and every movement is recorded in a queryable ledger.

## Backend Behavior

- New `WalletTransaction` model (`type`: `DEBIT`/`CREDIT`, `status`, `providerReference`, `idempotencyKey`, `metadata`) and `WalletsService#recordTransaction()`, which atomically creates the transaction row and adjusts `balanceCached` in one `$transaction`.
- Wired into the three places money already moved without a ledger: `cycles.service.ts#pay()` (DEBIT for the contribution, including any admin-fee top-up and late fee already folded into the payment amount), `#processPayout()` (CREDIT to the recipient), and `#attemptSystemRecoveryDebits()` (DEBIT for the recovered amount, from [docs/26-slice-17-system-triggered-recovery-debit.md](26-slice-17-system-triggered-recovery-debit.md)).
- `recordTransaction()` is idempotent on its own key (prefixed `wallet-` plus the caller's existing idempotency key) and is a safe no-op if the user has no wallet yet (defensive, not expected to occur given wallet-creation gating elsewhere).
- New endpoint: `GET /api/wallets/me/transactions` (bounded `take`, default 50, max 200).
- Prisma migration `20260620105041_wallet_transactions`.

## Scope Note: No Balance Enforcement

This is deliberately a ledger-only change. `recordTransaction()` does not block a `DEBIT` for insufficient funds — every existing contribution/payout/recovery flow already ran as an unconditional mock movement with no real balance check, and there is currently no "top up your wallet" deposit flow for a member to actually fund a positive balance before contributing. Adding enforcement now would be a much larger behavior change (blocking flows that work today) than "add a ledger," so it's left as an explicit follow-up. Balances can legitimately go negative in this system today, same as before this slice — the difference is that movement is now recorded and the number is correct, not just always zero.

## Live Smoke Test

`scripts/smoke-wallet-ledger.sh`: two members start with `balance = 0`; both pay a cycle 1 contribution and their balances correctly become `-1000`; the cycle 1 recipient's payout is processed and their balance correctly becomes `-1000 + 1980 = 980`; `GET /api/wallets/me/transactions` returns both the `DEBIT` and `CREDIT` entries with correct amounts and provider references.
