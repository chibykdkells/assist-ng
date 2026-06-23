# Slice 3: Mobile Group Discovery And Joining

## Goal

Let verified members discover public groups, review join requirements, store consent, and join eligible contribution groups from the mobile app.

## Current Implementation Notes

- Mobile loads group detail for the selected group through `GET /api/groups/:id`.
- The Groups card shows wallet, identity, consent, membership, and `canJoin` status.
- `POST /api/groups/:id/join-consent` stores immutable join consent with terms version `assist-mobile-v1`.
- `POST /api/groups/:id/join` adds the member when wallet, identity, capacity, group status, and consent requirements are satisfied.
- `POST /api/groups/:id/join-requests` is available from mobile as a fallback for admin review.

## Smoke Result

- Fresh mobile-style member registration, email verification, phone verification, wallet creation, and identity verification passed.
- Selected open public group `Assist NG Pilot Group`.
- Before consent, `canJoin = false`.
- After consent, `canJoin = true`.
- Direct join returned `VIEW_GROUP`.
