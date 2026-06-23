# Slice 13: Governance Payout-Order Voting

Date: 2026-06-19

## Outcome

Group admins can now propose a change to the future payout order, and active members vote on it, matching the governance rules in [docs/06-ats-and-state-machines.md](06-ats-and-state-machines.md): 50%+1 quorum, 24-hour voting window, maximum 2 extensions, changes apply to future cycles only.

## Backend Behavior

- `GroupMember.payoutOrder` is assigned (1..N, by join order) when a group starts in `groups.service.ts#start()`. `cycles.service.ts` now selects recipients by `payoutOrder` (falling back to `joinedAt`) instead of raw join order, so a later reorder can change who receives future cycles.
- A member's payout slot is **locked** the moment a contribution cycle is created for them, not just when the payout completes. `POST /api/groups/:groupId/governance/proposals` only accepts a `proposedOrder` that is an exact permutation of the *remaining, not-yet-cycled* active members — admins cannot reorder a member who already has a cycle (in progress or paid).
- Quorum is `floor(activeMemberCount / 2) + 1` measured against all active members, not just the remaining ones (everyone votes; only the unscheduled ones get reordered).
- A proposal resolves early as soon as the outcome is mathematically decided — either enough `APPROVE` votes have already hit quorum, or the remaining un-cast votes can no longer reach quorum — without waiting for every member to vote or for the 24-hour window to elapse. It also resolves on read if `votingEndsAt` has passed.
- `POST /api/governance/proposals/:proposalId/extend` lets the group admin add another 24 hours, capped at 2 extensions, while the proposal is still `OPEN`.
- Approval applies the new order by offsetting `payoutOrder` past the count of already-existing cycles, so past/in-progress recipients are never displaced or duplicated.
- New endpoints: `POST /api/groups/:groupId/governance/proposals`, `GET /api/groups/:groupId/governance/proposals`, `GET /api/governance/proposals/:proposalId`, `POST /api/governance/proposals/:proposalId/votes`, `POST /api/governance/proposals/:proposalId/extend`.
- New audit actions: `GOVERNANCE_PROPOSAL_CREATED`, `GOVERNANCE_VOTE_CAST`, `GOVERNANCE_PROPOSAL_EXTENDED`, `GOVERNANCE_PROPOSAL_APPROVED`, `GOVERNANCE_PROPOSAL_REJECTED`.
- New notification type `GOVERNANCE` and template keys `GOVERNANCE_VOTE_OPENED` / `GOVERNANCE_VOTE_COMPLETED`.
- Prisma migration `20260619145808_governance_proposals` adds `GovernanceProposal`, `GovernanceVote`, and `GroupMember.payoutOrder`.

## Web And Mobile UI

- Web admin group detail now has a Governance panel: a reorderable (Up/Down) list of members who don't yet have a scheduled cycle, an "Open vote" action that creates the proposal, live tally/state/voting-deadline display, Approve/Reject voting, and an admin-only Extend 24h action (disabled past 2 extensions).
- Mobile member dashboard shows open and resolved governance proposals for the selected group with Approve/Reject voting; mobile does not create proposals — proposing stays web-first, consistent with [docs/19-slice-11-mobile-admin-workspace.md](19-slice-11-mobile-admin-workspace.md)'s decision that denser admin operations remain on web.
- `apps/web/app/lib/api.ts` and the inline `apiRequest` helpers in `apps/mobile/App.tsx` both gained `listGovernanceProposals`, `createGovernanceProposal` (web only), `castGovernanceVote`, and `extendGovernanceVoting` (web only) client functions.

## Notes

This slice only covers the payout-order proposal type. Exceptional member exit (`MEMBER_EXIT_REVIEW`, 48-hour vote, continue-without-member or terminate) uses the same `CycleState` value already in the schema but is not yet implemented and remains a future slice.

## Live Smoke Tests

- `scripts/smoke-governance-proposal.sh`: API-only smoke test. Creates 3 members, starts a 3-member group, has the admin propose reordering the two not-yet-cycled members, casts 2 of 3 approve votes (quorum reached early), confirms the proposal resolves to `APPROVED` without waiting for the third vote or 24 hours, and confirms cycle 2's recipient reflects the new order while cycle 1's already-fixed recipient is untouched.
- `scripts/setup-governance-ui-demo.sh`: sets up a 3-member group where the seeded platform admin is a real member/group-admin, for driving the web UI live. Used to verify in the browser preview: reordering the two unscheduled members via Up/Down, opening a vote, casting the admin's vote (tally updated to `1/2`, button became disabled "Voted"), then resolving via the second member's API vote and confirming the web UI refreshed to show `APPROVED`, `2/2 approve`, and the final order.
