# Slice 2: Wallet And Identity Verification

## Goal

Let a verified member create an Assist NG wallet and complete Level 1 identity verification without storing NIN or BVN.

## Current Implementation Notes

- `GET /api/wallets/me` returns the current wallet or `CREATE_WALLET`.
- `POST /api/wallets/create` creates a mock active wallet and returns `IDENTITY_VERIFICATION`.
- `GET /api/verifications/me` returns identity verification status.
- `POST /api/verifications/identity` requires an existing wallet, marks identity verified, and returns `JOIN_GROUPS`.
- The API response explicitly reports `storedSensitiveData.nin = false` and `storedSensitiveData.bvn = false`.
- Mobile now shows an onboarding card after sign-in with wallet status, identity status, wallet creation fields, and identity verification fields.

## Smoke Result

- Fresh mobile-style member registration, email verification, phone verification, login, wallet creation, and identity verification passed against API `3007`.
- Wallet smoke returned `ACTIVE` and next step `IDENTITY_VERIFICATION`.
- Identity smoke returned `identityVerified = true`, next step `JOIN_GROUPS`, and no NIN/BVN storage.
