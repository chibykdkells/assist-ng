# Slice 18: Cooperative Management Foundation

Date: 2026-06-20

## Outcome

`COOPERATIVE_ADMIN` has existed as a platform `UserRole` since early slices, gating several admin endpoints (audit logs, notifications, assist-score lookups) — but there was no `Cooperative` entity for it to actually scope to; it granted the same platform-wide visibility as `PLATFORM_ADMIN`. [docs/03-data-model.md](03-data-model.md) also documented `cooperatives`/`cooperative_members` tables that were never built. This slice adds the foundational entity and membership model, plus the ability to attach groups to a cooperative — UI and the broader per-cooperative scoping of existing admin endpoints are deliberately deferred to a later slice (per current direction: lay backend foundations first, UI after).

## Backend Behavior

- New `Cooperative` and `CooperativeMember` models (role: `ADMIN`/`MEMBER`, independent of the platform-level `UserRole` — same decoupled pattern as `GroupMember.role` vs `User.role`).
- `POST /api/cooperatives` — any authenticated user can create one; creator becomes its `ADMIN` member. `GET /api/cooperatives` lists the caller's cooperatives. `GET /api/cooperatives/:id` returns detail plus the cooperative's groups (member-only). `POST /api/cooperatives/:id/members` adds an existing user by email (admin-only) — a simpler direct-add rather than a full pending-invitation flow, to keep this slice's scope tight.
- `Group.cooperativeId` (optional) links a group to a cooperative. `groups.service.ts#create()` now validates that the creator is an `ADMIN` member of the target cooperative when `cooperativeId` is supplied; group creation without it is unchanged (personal/unaffiliated groups still work exactly as before).
- New audit actions: `COOPERATIVE_CREATED`, `COOPERATIVE_MEMBER_ADDED`.
- Prisma migration `20260620102935_cooperatives`.

## Scope Note

This is explicitly a foundation, not the full "Cooperative management" capability from [docs/01-master-product-spec.md](01-master-product-spec.md)'s Core Platforms list (no cooperative-scoped admin dashboard, no per-cooperative audit/report scoping yet — `COOPERATIVE_ADMIN` still behaves platform-wide). No web or mobile UI was added this slice; shared types (`PublicCooperative`, `CooperativeDetailResponse`, etc.) were added to `packages/shared` so UI work can start directly from typed responses when it's time.

## Live Smoke Test

`scripts/smoke-cooperatives.sh`: member A creates a cooperative; member B is correctly blocked from viewing it before being added; A adds B as a member; B can then view it; A creates a group under the cooperative successfully; B is correctly blocked from creating a group under it (not a cooperative admin); the cooperative detail view correctly lists the created group.
