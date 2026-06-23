# Slice 15: Enforcement Modes

Date: 2026-06-20

## Outcome

`Group.enforcementMode` (`LENIENT` / `STANDARD` / `STRICT`) was selectable at group creation but had no effect — every group used a hardcoded 3-day grace period and a flat `-25` ATS default penalty regardless of mode. Grace duration and default-penalty magnitude now follow the mode, matching [docs/06-ats-and-state-machines.md](06-ats-and-state-machines.md):

| Mode | Grace | Default penalty |
| --- | --- | --- |
| Lenient | 24 hours | -8 (small) |
| Standard | 24 hours | -15 (medium) |
| Strict | None — immediate default | -25 (larger) |

## Backend Behavior

- `cycles.service.ts` now reads the group's `enforcementMode` inside `evaluate()` and looks up a per-mode config (`ENFORCEMENT_CONFIG`) instead of hardcoding `daysAfter(dueAt, 3)` and `-25`.
- For `STRICT` groups, the `COLLECTING -> GRACE` transition is skipped entirely: a past-due cycle goes straight into default evaluation on the next `evaluate()` call, with `graceEndsAt` set equal to `dueAt` (no grace window at all).
- For `LENIENT`/`STANDARD` groups, grace duration changed from a flat 3 days to 24 hours (`dueAt + 24h`), per spec.
- New `hoursAfter()` helper alongside the existing `daysAfter()`.

## Scope Note: Late Fees Deferred

Spec text for Standard mode says "fixed late fee," but no product or architecture doc specifies where that fee's revenue should go — unlike the platform fee, which clearly accrues to the platform. Implementing fee collection would mean inventing an unscoped financial flow (who receives it, does it affect `payoutAmount`, is it tracked separately in `cycleSummary`). Rather than guess, this slice implements only the two fully-specified, unambiguous behaviors (grace duration, ATS penalty magnitude) and leaves late-fee collection as an explicitly open decision for a future slice once the destination is defined.

## Web And Mobile UI

`enforcementMode` was selectable at group creation but never displayed again afterward — its effect was invisible. Both the web admin group detail panel and the mobile group/cycle card now show an "Enforcement" row describing the active mode's behavior (e.g. "Standard (24h grace, medium ATS penalty)"), via a small `describeEnforcementMode()` helper duplicated in both apps (no shared UI-string module exists yet to put it in once).

## Live Smoke Test

`scripts/smoke-enforcement-modes.sh` creates a `STRICT` group and a `LENIENT` group, backdates each cycle's `dueAt` directly in Postgres via `psql` (to avoid waiting real days), and confirms:

- `STRICT`: cycle moves directly from `COLLECTING` to `NEEDS_ATTENTION` on the first `evaluate()` call past due date, with `-25` ATS points recorded for both unpaid members and `graceEndsAt === dueAt`.
- `LENIENT`: cycle moves to `GRACE` with `graceEndsAt = dueAt + 24h` exactly, no default events recorded yet. After backdating `graceEndsAt` to the past and evaluating again, the cycle moves to `NEEDS_ATTENTION` with `-8` ATS points recorded for both unpaid members.

## Notes

`STANDARD` (`-15`, 24h grace) was not separately smoke-tested live since it shares the same grace-duration code path as `LENIENT` (only the penalty constant differs) and the constant is read from the same config map already exercised by both other modes.
