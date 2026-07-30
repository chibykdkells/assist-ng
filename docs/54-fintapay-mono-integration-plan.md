# Fintapay + Mono Integration Plan

Status: partnership confirmed (July 2026). This document records the division of
responsibilities, where each provider plugs into the codebase, and the order of work.

## Division of responsibilities

| Concern | Provider | Where it plugs in |
| --- | --- | --- |
| Licensed wallet rails (virtual accounts, deposits, withdrawals, transfers) | Fintapay | `apps/api/src/modules/wallets/wallet-provider.adapter.ts` (`WalletProviderAdapter` — implement `FintapayWalletProviderAdapter`) |
| Bank account linking + statement data (feeds financial stability score) | Mono | `apps/api/src/modules/verifications` + `apps/api/src/modules/assist-score` (`financialStabilityScore`) |
| Identity lookup (BVN/NIN) for KYC Level 1+ | Mono (Lookup) | `apps/api/src/modules/verifications/verifications.service.ts#verifyIdentity` |

The internal ledger (`WalletTransaction` + `Wallet.balanceCached`) remains the source of
truth for app behaviour. Providers move real money and supply references for
reconciliation; the ledger is never derived from provider state at read time.

## Codebase seams already in place

- `WalletProvider` enum in Prisma already includes `FINTAVA` — use it for the Fintapay
  wallets (no migration needed).
- `WALLET_PROVIDER` env selects the adapter at boot via
  `createWalletProviderAdapter()`. `mock` keeps current behaviour; `fintapay` fails fast
  until the adapter lands, so mock money can never masquerade as real rails.
- `recordTransaction()` is atomic (conditional debit via `enforceBalance`), and every
  money operation already carries an idempotency key — pass these through as the
  provider's idempotency/reference keys.

## Fintapay adapter — implementation checklist

1. `provisionWallet()` — create the customer + virtual account at Fintapay on wallet
   creation; store their account/wallet id as `providerWalletReference`.
2. `initiateDeposit()` — deposits are provider-initiated in practice (customer pays into
   the virtual account). Implement a webhook endpoint (`FINTAPAY_WEBHOOK_SECRET` for
   signature verification) that credits the ledger via `recordTransaction()` with the
   provider's transfer reference as the idempotency key. The current API-initiated
   deposit stays as the mock/dev path.
3. `initiateWithdrawal()` — must not move money before the enforced ledger debit
   succeeds (see the NOTE in `wallets.service.ts#withdraw`). Stage the transfer, debit
   the ledger, then execute; re-credit (compensate) if the provider transfer fails.
4. Reconciliation job — daily sweep comparing ledger totals against Fintapay balances;
   alert on drift. This is the control auditors/regulators ask about first.
5. Webhook handling must be idempotent (providers redeliver) and verify signatures.

## Mono — implementation checklist

1. Account linking: exchange the Mono Connect widget code server-side
   (`MONO_SECRET_KEY`), store the Mono account id on `UserVerification`, and set
   `financialProfileVerifiedAt`.
2. Identity: BVN/NIN lookup during `verifyIdentity` to move users to `LEVEL_1`+.
   Keep the existing posture of not storing raw NIN/BVN (the audit metadata already
   records `storedSensitiveData: { nin: false, bvn: false }`) — store only Mono's
   reference.
3. Score feed: periodic statement/income pull to compute `financialStabilityScore`
   inputs; record score events through the existing `assist-score` event pipeline.
4. Webhooks (`MONO_WEBHOOK_SECRET`): handle unlink/reauthorisation events so a stale
   linked account cannot keep inflating a trust score.

## Order of work

1. Real OTP delivery (Termii/Twilio) for email/phone/password-reset — closes the
   account-takeover hole; nothing else should ship before this.
2. Fintapay wallets + deposit webhook (replaces mock free-money deposits).
3. Fintapay withdrawals with compensation flow.
4. Mono identity lookup (KYC Level 1), then account linking + score feed.
5. Reconciliation job + provider-facing integration tests.

## Regulatory note

Partnering with licensed rails (Fintapay) rather than holding funds directly is the
right CBN posture — user balances live in provider-side accounts, Assist orchestrates.
Keep NDPR in view for Mono data: collect only what the score needs, and document
retention.
