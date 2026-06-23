# Slice 21: Deposit UI

Date: 2026-06-20

## Outcome

The first UI slice after a run of backend-only slices, and it directly fixes the regression introduced in [docs/29-slice-20-wallet-balance-enforcement-and-deposit.md](29-slice-20-wallet-balance-enforcement-and-deposit.md): contribution payments now correctly fail in the UI for unfunded wallets, and there was no way to fund one from the UI. There now is.

## Web

- `apps/web/app/lib/api.ts` gained `depositToWallet()` and `getWalletTransactions()`.
- The Wallet panel (admin dashboard) gained a deposit amount input + "Deposit" button, shown once a wallet exists, plus a "Recent transactions" list (latest 5) shown whenever any exist. Wallet and transaction history both load on sign-in.
- Live-verified in the browser preview: deposited `NGN 5,000` as the seeded admin, balance updated to `NGN 5,000` immediately, success notice rendered (`"Deposited NGN 5,000. New balance: NGN 5,000."`), and the new `Credit +NGN 5,000` entry appeared in Recent transactions — screenshotted for visual confirmation.

## Mobile

- `OnboardingCard` gained a deposit amount field + button, shown whenever the member has an active wallet (regardless of identity verification status, since funding doesn't depend on identity).
- New inline API function `depositToWallet()` following the existing `apiRequest<T>()` pattern used throughout `App.tsx`.
- Verified via mobile typecheck (clean) and a live Metro bundler check (still serving correctly) — full native-device interaction testing isn't available in this environment, same limitation noted in earlier mobile work this session.

## Notes

This intentionally only covers depositing — there is still no withdrawal flow, and no admin-facing view of other members' wallets/balances. Both are reasonable follow-ups but weren't required to unblock the regression from Slice 20.
