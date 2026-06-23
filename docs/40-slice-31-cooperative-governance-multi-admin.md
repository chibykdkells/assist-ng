# Slice 31: Per-Cooperative Governance and Multi-Admin Role Management

Date: 2026-06-21

## Why

Continuing "cooperative management depth" from Slice 30. Cooperatives could already have multiple admins in the schema (`CooperativeMemberRole`), but there was no actual way to *become* a second admin, and — more importantly — no safeguard against a single admin unilaterally demoting every other admin or removing members at will. A cooperative with several admins needs collective decision-making for consequential actions, the same way groups already have `GovernanceProposal`/`GovernanceVote` for payout-order changes and member exits.

## Design

- **Promotion is direct and unilateral**: any current admin can promote a fellow member to admin immediately, no vote required. This is purely additive — it never reduces anyone's standing — so gating it behind a vote would just add friction without a real risk it protects against.
- **Demotion and removal go through a vote**: mirrors the Group-level `GovernanceProposal`/`GovernanceVote` pattern, but the voting body is the cooperative's *current admins only*, not the full membership (this is an administrative decision, not a member referendum). Quorum is `floor(adminCount / 2) + 1`. A proposal resolves the moment quorum is reached or becomes mathematically unreachable (whichever comes first) — no need to wait for the 48-hour voting window to expire unless it just sits unresolved.
- **Sole-admin protection**: demoting or removing the only remaining admin is blocked outright, even before a vote could be proposed — there must be at least 2 admins to propose a demotion/removal of an admin, otherwise the cooperative would be left with zero admins.

## Schema

- `CooperativeProposalType` (`ADMIN_DEMOTION` | `MEMBER_REMOVAL`), `CooperativeProposalState` (`OPEN`/`APPROVED`/`REJECTED`/`EXPIRED`).
- `CooperativeProposal`: `cooperativeId`, `proposedById`, `targetMemberId`, `type`, `state`, `reason`, `quorumRequired`, `votingEndsAt`, `resolvedAt`.
- `CooperativeProposalVote`: reuses the existing `GovernanceVoteChoice` enum (`APPROVE`/`REJECT`) rather than duplicating it.
- New audit actions: `COOPERATIVE_MEMBER_PROMOTED`, `COOPERATIVE_GOVERNANCE_PROPOSAL_CREATED`, `COOPERATIVE_GOVERNANCE_VOTE_CAST`, `COOPERATIVE_GOVERNANCE_PROPOSAL_APPROVED`, `COOPERATIVE_GOVERNANCE_PROPOSAL_REJECTED`.
- Migration `20260621052900_cooperative_governance` — purely additive, no destructive cleanup needed.

## Backend

- New `CooperativeGovernanceService` (separate from the already-large `CooperativesService`): `propose()`, `castVote()`, `listForCooperative()`.
- `CooperativesService#promoteMember()` for the direct promotion path.
- Endpoints: `POST /api/cooperatives/:id/members/:memberId/promote`, `POST /api/cooperatives/:id/governance/demote`, `POST /api/cooperatives/:id/governance/remove`, `GET /api/cooperatives/:id/governance/proposals`, `POST /api/cooperatives/proposals/:proposalId/vote`.
- Resolving a proposal notifies the target member of the outcome either way (demoted/removed, or the vote closed without enough support).

## Web

- Each member row in the cooperative detail panel now shows "Promote to admin" (for members), "Propose demotion" (for admins), and "Propose removal" (for anyone), each admin-only and hidden for the signed-in user's own row, with an inline reason field.
- New "Governance proposals" panel listing open and resolved proposals with vote tallies, quorum, and Approve/Reject buttons (hidden once the current admin has already voted, or the proposal has closed).

## Live Verification

- `scripts/smoke-cooperative-governance.sh`: blocked demoting a non-admin; direct promotion succeeded and a second promotion attempt correctly conflicted; a non-admin member was correctly forbidden from both proposing and voting; a real 2-admin demotion vote resolved to `REJECTED` once the target voted against their own demotion (1 approve, 1 reject, quorum 2 unreachable) — and the target was confirmed still an admin afterward.
- Browser: added a second member to a real cooperative, promoted them to admin live (row correctly switched from "Promote to admin" to "Propose demotion"), proposed a demotion with a reason, confirmed the proposal appeared as `OPEN` with `0 approve / 0 reject (need 2)`, cast an Approve vote, and confirmed it updated to `1 approve / 0 reject (need 2)` while correctly staying `OPEN` (quorum not yet reached) and the vote buttons disappearing for the user who already voted.
- Full workspace typecheck and the API Jest suite both pass.
