# Slice 16: Payout Order Methods And Late-Fee Destination

Date: 2026-06-20

## Outcome

[docs/01-master-product-spec.md](01-master-product-spec.md) lists four "supported payout methods" for establishing the initial rotation order: Fixed order, Random draw, Admin assigned, Voting based. Only fixed order (join order) was implemented. All four now work, and the late-fee revenue destination left open in [docs/24-slice-15-enforcement-modes.md](24-slice-15-enforcement-modes.md) has been defined and implemented.

This is a distinct concept from `PayoutMethod` (`ROTATIONAL`/`SAVINGS`/`CONTRIBUTION_ONLY`), which is the group's overall structure type and stays locked to `ROTATIONAL` per the existing MVP scope decision. The new field is `Group.payoutOrderMethod`.

## Payout Order Methods

- **FIXED_ORDER** (default): unchanged — payout order follows join order, assigned at group start.
- **RANDOM_DRAW**: at `start()`, active member IDs are shuffled (Fisher-Yates) before `payoutOrder` is assigned.
- **ADMIN_ASSIGNED**: `POST /api/groups/:id/start` now accepts an optional `payoutOrder: string[]` body. For this method it's required — a permutation of every active member's ID — and is validated and used directly. Starting without it returns a clear error.
- **VOTING_BASED**: reuses the Slice 13 governance proposal/vote infrastructure rather than building a parallel mechanism. `governance.service.ts#getActiveGroupWithMembers` now accepts an `allowPreStartVoting` flag: `createProposal` (payout-order-change proposals only, not member-exit) passes `true`, which permits creating a `PAYOUT_ORDER_CHANGE` proposal on a group that is still `OPEN` (not yet `ACTIVE`) when `payoutOrderMethod === VOTING_BASED`. `start()` requires an `APPROVED` proposal to exist for the group before it will start, and uses that proposal's `proposedOrder` as the starting order.

All four methods funnel through a single `groups.service.ts#resolveStartingPayoutOrder()` that returns the final ordered member-ID list, which `start()` uses both to assign `payoutOrder` and to pick cycle 1's recipient — fixing a related correctness issue: `calculateCycleAmounts()` previously always read `started.members[0]` (join-order array) for fee-mode calculation, which would have been wrong for any non-fixed method. It now receives the actual resolved order.

## Late-Fee Destination

Decision: **the platform**, mirroring how `platformFeeAmount` already works. A late fee is a deterrent cost charged to the late payer, not revenue owed to the cycle recipient — it is tracked but never added to `payoutAmount`, the same way this mock system already "tracks but never moves" the platform fee (no real money moves in this codebase yet for any fee).

- `STANDARD` enforcement mode charges a flat `NGN 100` late fee when a member pays while the cycle is in `GRACE`. `LENIENT` charges none (per spec). `STRICT` has no `GRACE` state for a late-but-in-window payment to occur in.
- New `ContributionPayment.lateFeeAmount` (per-payment) and `ContributionCycle.lateFeeTotalAmount` (cycle aggregate) fields. `cycles.service.ts#pay()` adds the fee to the payer's `amount` when applicable and tracks it on both records.
- Prisma migration `20260620085058_payout_order_method_and_late_fees`.

## Web And Mobile UI

- Web group-creation form gained a "Payout order" select (Fixed order / Random draw / Admin assigned / Voting based).
- Web's existing payout-order reorder UI (Up/Down list, built in Slice 13 for post-start governance proposals) is now reused for the `ADMIN_ASSIGNED` pre-start case: when a group is `OPEN` with that method, the same list appears with a "Set starting payout order" label and no "Open vote" button — the order is picked up directly by the "Start group" button. For `VOTING_BASED` `OPEN` groups, the existing "Open vote" path now works pre-start too (governance panel was previously only meaningfully active for `ACTIVE` groups).
- Both web and mobile cycle cards show a "Late fees" row when `lateFeeTotalAmount > 0`.
- Mobile's lighter create-group flow does not expose `payoutOrderMethod` (consistent with it already omitting several other creation fields) — it omits the field and the API defaults to `FIXED_ORDER`.

## Live Smoke Test

`scripts/smoke-payout-order-methods.sh` runs all four scenarios against the real API/Postgres:

1. **RANDOM_DRAW**: group of 3, cycle 1 recipient was a member other than the join-order-first member, confirming the shuffle ran.
2. **ADMIN_ASSIGNED**: starting without `payoutOrder` returns a clear `BAD_REQUEST`; starting with an explicit order `[C, A, B]` makes C cycle 1's recipient.
3. **VOTING_BASED**: starting before any vote returns a clear `BAD_REQUEST`; a pre-start `PAYOUT_ORDER_CHANGE` proposal for order `[B, C, A]` is created while the group is still `OPEN`, resolves to `APPROVED` on 2-of-3 quorum, and starting afterward succeeds with B as cycle 1's recipient.
4. **Late fee**: a `STANDARD`-mode cycle's `dueAt` is backdated via `psql`, `evaluate()` moves it to `GRACE`, and a late payment returns `payment.amount = 1100`, `payment.lateFeeAmount = 100`, `cycle.lateFeeTotalAmount = 100` for a `NGN 1000` base contribution.
