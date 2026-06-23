# Slice 32: Cooperative Governance Audit Fix and Mobile Parity

Date: 2026-06-21

## Why

Going deeper on Slice 31's per-cooperative governance work surfaced two gaps worth closing immediately rather than letting them sit: the per-cooperative scoped audit log (built in Slice 25) didn't actually show governance events, and mobile had zero governance UI despite web getting full support in Slice 31.

## A Real Gap Found and Fixed

`CooperativesService#getCooperativeAuditLogs()` filters `AuditLog` rows by an `OR` of known target types relevant to a cooperative — `Cooperative`, `CooperativeInvitation`, `CooperativeMember`, and `Group`. When Slice 31 added `CooperativeGovernanceService`, its audit events (`COOPERATIVE_GOVERNANCE_PROPOSAL_CREATED`, `COOPERATIVE_GOVERNANCE_VOTE_CAST`, `COOPERATIVE_GOVERNANCE_PROPOSAL_APPROVED`/`REJECTED`) used `targetType: "CooperativeProposal"`, which was never added to that filter. The events were being recorded correctly — `record()` was always called with the right metadata — they just weren't *visible* through the scoped admin view.

Confirmed with real data: queried `GET /api/cooperatives/:id/audit-logs` for a cooperative where a real demotion proposal and vote had just been cast, and only `COOPERATIVE_MEMBER_PROMOTED` showed up (because its `targetType` is `CooperativeMember`, already in the filter) — the proposal and vote were silently missing. Added `{ targetType: "CooperativeProposal", metadata: { path: ["cooperativeId"], equals: cooperativeId } }` to the `OR` list and re-confirmed against the same cooperative: `COOPERATIVE_GOVERNANCE_VOTE_CAST` and `COOPERATIVE_GOVERNANCE_PROPOSAL_CREATED` both now appear.

## Mobile Governance Parity

`apps/mobile/App.tsx` gained the same governance actions web already had: `promoteCooperativeMember()`, `proposeCooperativeDemotion()`, `proposeCooperativeRemoval()`, `listCooperativeProposals()`, `castCooperativeProposalVote()`. The `CooperativesCard` component's admin-only section now lists fellow members with Promote/Demote/Remove buttons (hidden for the signed-in user's own row), a shared reason field, and a governance proposals list with vote tallies, quorum, and Approve/Reject buttons (hidden once the user has already voted).

Learned from Slice 29's bundling lesson: every new shared-package reference here is `type`-only (`CooperativeMemberPromoteResponse`, `CooperativeProposalsListResponse`, etc.) — no new runtime value imports from `@assist/shared` were introduced, so the Metro bundling pitfall from that slice doesn't apply here. Verified anyway by directly curling the compiled bundle after restarting Metro.

## Verification

- Full workspace typecheck and the API Jest suite both pass.
- Re-ran `scripts/smoke-cooperative-governance.sh` against the restarted API to confirm nothing regressed from the audit-log fix — still resolves to `REJECTED` correctly when the target votes against their own demotion.
- Verified the audit-log fix directly against real data (see above), not just via the smoke script's own state.
- Verified the mobile bundle compiles cleanly after the governance UI changes: restarted Metro, curled `http://localhost:8081/node_modules/expo/AppEntry.bundle?platform=ios&dev=true` directly, got HTTP 200, confirmed zero `Unable to resolve` errors, and confirmed the new governance code (`onCastCooperativeProposalVote`, `CooperativesCard`) is actually present in the compiled output.
