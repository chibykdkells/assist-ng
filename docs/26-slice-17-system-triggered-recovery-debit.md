# Slice 17: System-Triggered Recovery Debit

Date: 2026-06-20

## Outcome

[docs/06-ats-and-state-machines.md](06-ats-and-state-machines.md)'s Recovery Framework was the last unimplemented piece of the spec: "system only" recovery debit for members who already received a payout. Previously, "recovery" only existed as a member voluntarily re-paying during `NEEDS_ATTENTION` — never an automated system-side debit. That gap is now closed for `PREMIUM_TRUST` groups.

## Eligibility And Trigger

Per spec, recovery debit requires the member to have a debit-mandate consent — Mono integration is deferred (per [docs/21-roadmap-future-use-cases.md](21-roadmap-future-use-cases.md)), so `PREMIUM_TRUST` group membership is used as the available debit-mandate signal (Premium Trust already requires the mandate at the product level per [docs/01-master-product-spec.md](01-master-product-spec.md)).

Recovery debit attempts only as a side effect of `cycles.service.ts#evaluate()` reaching default — never as a direct admin or member action, which is the closest a synchronous mock system gets to "system-only" triggering without a real job queue. For each defaulted member in a `PREMIUM_TRUST` group's cycle:

1. Member must have a `COMPLETED` payout elsewhere in the group's history (the actual debit-mandate-equivalent eligibility check).
2. Attempt count for this cycle/member must be under 3 (`MAX_RECOVERY_ATTEMPTS`).
3. Must be within 30 days of the cycle's due date (`MAX_RECOVERY_WINDOW_DAYS`).

If eligible, the debit always mock-succeeds (same simplification as every other mock wallet operation in this codebase) and:
- Creates a `RecoveryAttempt` record (new model).
- Creates a `ContributionPayment` (status `PAID`) so collection totals are correct.
- Records an ATS `RECOVERY` event (`+8`, reusing the existing event type).
- Audits `RECOVERY_ATTEMPT_RECORDED` and notifies the member (`RECOVERY_PAYMENT_RECORDED` template, reused).

If recovery clears every remaining unpaid member, the cycle moves straight to `READY_TO_PAY` in the same `evaluate()` call — no further action needed from anyone.

## Schema

Prisma migration `20260620101440_recovery_attempts` adds `RecoveryAttempt` (id, groupId, cycleId, userId, amount, attemptNumber, status, providerReference, attemptedAt) and `RecoveryAttemptStatus`, plus the `RECOVERY_ATTEMPT_RECORDED` audit action.

## Notes

- This is distinct from the existing member-initiated recovery path (paying voluntarily during `NEEDS_ATTENTION`), which is unchanged and still applies to non-`PREMIUM_TRUST` groups.
- "Member notified before attempt" (spec wording) collapses into a single after-the-fact notification in this synchronous system — there is no real gap between "attempt" and "complete" to notify in between.
- No web/mobile UI was added for this slice — it is fully automatic and requires no user action; the existing audit log and notification panels already surface it without new UI work.

## Live Smoke Test

`scripts/smoke-recovery-debit.sh`: a 2-member `PREMIUM_TRUST`/`STRICT` group runs cycle 1 to payout (member A receives it), then in cycle 2 member B pays but A does not. Backdating `dueAt` and calling `evaluate()` confirms: A's default is recorded (`-25`, per `STRICT` mode), the system immediately and automatically debits A via the recovery path, and the cycle moves to `READY_TO_PAY` (`collectedTotal = 2000 = expectedTotal`) with both payments showing `PAID` — without A ever calling the pay endpoint.
