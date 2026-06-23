# Slice 25: Cooperative Legal Compliance, Invitations, Bulk Onboarding, and Scoped Audit

Date: 2026-06-21

## Why

Cooperatives previously had no real-world legal grounding — anyone could create one with just a name. Registering a cooperative society in Nigeria requires a state Ministry of Commerce and Cooperatives certificate (a registration number distinct from a CAC "RC" number) and a Tax Identification Number; the platform needed to capture that evidence and gate full activation behind a compliance review, the same way identity verification gates wallet access. Separately, cooperative admins had no way to invite members who weren't already added one-by-one, no way to onboard a member list in bulk, and no visibility into activity scoped to just their own cooperative (only the platform-wide admin audit view existed).

## Schema

- `Cooperative` gained: `legalName`, `registrationNumber` (unique), `tin`, `registrationCertificateReference` (mock reference string — no real file upload pipeline exists in this codebase, same pattern as `selfieReference`), `verificationStatus` (`CooperativeVerificationStatus`: `PENDING_VERIFICATION` default / `VERIFIED` / `REJECTED`), `verifiedAt`, `verifiedById`, `rejectionReason`. This is deliberately separate from the existing `CooperativeStatus` (`ACTIVE`/`ARCHIVED`), which is operational, not a compliance signal.
- New `CooperativeInvitation` model (mirrors `GroupInvitation`): pending/accepted/declined/cancelled invites to existing users only.
- New audit actions: `COOPERATIVE_VERIFIED`, `COOPERATIVE_REJECTED`, `COOPERATIVE_INVITATION_CREATED/ACCEPTED/DECLINED`, `COOPERATIVE_BULK_MEMBERS_ADDED`.
- Migration `20260621033530_cooperative_legal_compliance_and_invitations`. Applied via the manual `prisma migrate diff --script` → `migrate resolve --applied` workflow (not `migrate dev`) because this non-interactive environment can't answer Prisma's interactive data-loss confirmation prompt — the same issue would block any future migration that adds a new unique constraint. Two leftover test cooperatives from earlier slices' live verification were deleted first so the new required, no-default columns could be added cleanly.

## Backend

- `POST /api/cooperatives` now requires `legalName`, `registrationNumber`, `tin`, `registrationCertificateReference`; rejects duplicate registration numbers; new cooperatives start `PENDING_VERIFICATION`.
- Invitation flow (distinct from the existing direct `addMember`): `POST /api/cooperatives/:id/invitations` (admin invites an existing user by email), `GET /api/cooperatives/invitations/mine`, `POST /api/cooperatives/invitations/:id/respond`.
- Bulk onboarding: `POST /api/cooperatives/:id/members/bulk` accepts up to 200 `{email, firstName, lastName, phone}` rows. Existing accounts are added directly (an admin uploading a vetted list is a stronger trust signal than a cold invite, so this intentionally skips the invitation step). New accounts are created with a generated temporary password, returned only in the response (never logged) since there's no real email/SMS delivery in this system to communicate it any other way.
- Platform-admin compliance review, added to the existing `AdminController` (`@Roles("PLATFORM_ADMIN")`): `GET /api/admin/cooperatives/pending-verification`, `POST /api/admin/cooperatives/:id/verify`, `POST /api/admin/cooperatives/:id/reject`.
- Per-cooperative admin scoping: `GET /api/cooperatives/:id/audit-logs`, cooperative-admin-only, additive to (not a replacement for) the platform-wide `GET /api/admin/audit-logs`. Filters by `targetType=Cooperative`/`targetId`, JSON-path metadata matches on `cooperativeId` for invitations/members, and group IDs under the cooperative.

## Web

- The cooperative creation form now collects all four legal fields (was going to break the existing form anyway once they became required — fixed it instead of leaving it broken).
- List/detail views show a `verificationStatus` pill alongside the operational status pill, plus the registration number.
- New admin-only bulk-add textarea (`email,firstName,lastName,phone` per line) showing per-row results including temporary passwords for newly created accounts.
- New "View cooperative audit log" button rendering the scoped audit feed inline.

## Live Verification

- `scripts/smoke-cooperative-legal-compliance.sh`: validation correctly rejects a cooperative missing legal fields; full creation succeeds as `PENDING_VERIFICATION`; duplicate registration number rejected; invite → list-mine → accept all work; bulk-add correctly distinguishes a newly created account from an already-a-member duplicate; a non-platform-admin is correctly forbidden from verifying; platform admin lists pending cooperatives, verifies, and a second verify attempt correctly conflicts; the scoped audit log returns exactly the cooperative's own event history.
- Browser: created "Browser Test Coop" with all legal fields through the live form, confirmed the `PENDING_VERIFICATION` pill and registration number rendered; clicked "View cooperative audit log" and confirmed `COOPERATIVE_CREATED` appeared; submitted a malformed bulk-add row and confirmed the nested DTO validation error surfaced correctly; resubmitted with a valid row and confirmed the new member, temporary password, and updated member count all appeared live.

## Scope Notes

- The full ~20-member Nigerian cooperative society membership minimum and physical-meeting/bye-laws requirements are real-world prerequisites handled offline before a group even reaches this platform — not enforced here, since this system only needs to capture the resulting legal registration evidence, not re-implement the registration process itself.
- Invitation UI (accept/decline from the invitee's own dashboard) is backend-complete but has no dedicated web/mobile screen yet — consistent with this session's "lay foundations first, UI after" sequencing already applied twice to governance and cooperatives.
