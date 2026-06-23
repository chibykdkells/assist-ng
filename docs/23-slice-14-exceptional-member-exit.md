# Slice 14: Exceptional Member Exit

Date: 2026-06-19

## Outcome

Group admins can now propose an exceptional exit for a member (death, incapacity, or permanent inability to continue), matching [docs/06-ats-and-state-machines.md](06-ats-and-state-machines.md)'s governance rules: the current contribution cycle pauses, a 48-hour vote runs, and the outcome is either "continue without member" or "terminate group." This reuses the proposal/vote infrastructure built in [docs/22-slice-13-governance-payout-order-voting.md](22-slice-13-governance-payout-order-voting.md) rather than introducing a parallel mechanism.

## Backend Behavior

- New `GovernanceProposalType` value `MEMBER_EXIT`, with its own 48-hour voting window (`PAYOUT_ORDER_CHANGE` keeps its existing 24-hour window — `VOTING_WINDOW_MS` is now keyed by type).
- `POST /api/groups/:groupId/governance/member-exit-proposals` (group-admin only) takes `{ targetUserId, reason }`. It rejects if the target is the recipient of the group's current active (non-terminal) cycle — that case requires waiting for the cycle to complete, since reassigning an already-locked payout is a financial-integrity risk we chose not to special-case.
- On creation, if the group has an active cycle (`COLLECTING`/`GRACE`/`NEEDS_ATTENTION`/`READY_TO_PAY`/`PAYOUT_PENDING`), it moves to `MEMBER_EXIT_REVIEW` — a `CycleState` value that already existed in the schema but was unused until now. No changes were needed to `cycles.service.ts`'s pay/evaluate/payout guards: none of them allow `MEMBER_EXIT_REVIEW`, so the cycle is automatically frozen.
- Voting reuses the existing `APPROVE`/`REJECT` choice and the same quorum rule (50%+1 of active members). `APPROVE` means "continue without member"; `REJECT` means "terminate group." Resolution reuses the same decisive-early-resolution logic from Slice 13.
- On `APPROVED`: the target member's status becomes `REMOVED`, `payoutOrder` is recalculated and compacted for the remaining active members (skipping the removed member; "no forced member top-up" — nobody else's contribution amount changes), and the paused cycle (if any) is restored to whatever state it was in before the pause.
- On `REJECTED`: the group's status becomes `CANCELLED`. The paused cycle is left in `MEMBER_EXIT_REVIEW` since the group is terminated and no further cycle action should be possible.
- The target member's name is snapshotted into the proposal payload (`targetUserName`) at creation time, so it stays correct in the API response and UI even after the member is removed and drops out of the active-members list.
- New audit actions: `MEMBER_EXIT_PROPOSAL_CREATED`, `MEMBER_EXIT_MEMBER_REMOVED`, `GROUP_TERMINATED`.
- New notification template key `MEMBER_EXIT_RESOLVED` (reuses the existing `GOVERNANCE` notification type and `GOVERNANCE_VOTE_OPENED` template for the opening notification).
- Prisma migration `20260619202951_member_exit_governance` adds `GovernanceProposalType.MEMBER_EXIT` and the three new audit actions.

## Web And Mobile UI

- Web admin Governance panel now type-aware: exceptional-exit proposals show "Exceptional exit", the target member's name, and the reason instead of a proposed order, with vote buttons relabeled "Continue without member" / "Terminate group" / "Extend 48h". A new "Propose exceptional member exit" mini-form (member select + reason input) sits below the payout-order reorder form.
- Mobile member dashboard renders exceptional-exit proposals in the same governance card with the same relabeled vote buttons; mobile still does not create proposals (web-first), consistent with prior slices.
- `apps/web/app/lib/api.ts` gained `createMemberExitProposal`. Shared types (`PublicGovernanceProposal`) gained `targetUserId`, `targetUserName`, and `reason`, and `GovernanceProposalType` gained `MEMBER_EXIT`.

## Live Smoke Tests

- `scripts/smoke-member-exit.sh` runs both outcomes end to end against the live API: Scenario 1 (3 members, exit proposal on a not-yet-cycled member, 2/2 approve) confirmed the cycle paused to `MEMBER_EXIT_REVIEW`, resolved to `APPROVED`, the target's membership became `REMOVED` (`memberCount` 3→2), and the cycle resumed to `COLLECTING` with its original recipient untouched. Scenario 2 (2/2 reject) confirmed the group moved to `CANCELLED` with no members removed.
- Live browser verification: created an exit proposal against the "Governance UI Demo" group (where the seeded admin is a real member), confirmed the web UI rendered "Exceptional exit", the target's name, reason, and relabeled buttons; cast votes via both the UI and the API and confirmed the panel refreshed to `APPROVED` with the correct tally; confirmed `targetUserName` survives in the API response after the member is removed.

## Notes

This completes both governance proposal types referenced in the original spec (payout-order change and exceptional member exit). No further governance proposal types are currently planned.
