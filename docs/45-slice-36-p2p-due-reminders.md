# Slice 36: P2P Loan Due-Date Reminders

Date: 2026-06-21

## Why

First of the two "deeper P2P" follow-ups requested (installment schedules and due-date reminders), and the smaller of the two — no schema change beyond a single nullable timestamp, so it shipped first. Borrowers had no advance warning before an agreement defaulted; the only signal was the default notification itself, after the fact.

## Design

- `P2PAgreement.reminderSentAt` (nullable timestamp) makes the whole operation idempotent — re-running the job never double-sends a reminder for the same agreement.
- `P2PAgreementsService#sendDueReminders()`: finds every `ACTIVE` agreement due within the next 48 hours that hasn't been reminded yet, notifies both the borrower and the lender with the exact outstanding amount and due date, then stamps `reminderSentAt`.
- Manual trigger (`POST /api/admin/p2p-agreements/send-due-reminders`, platform-admin only), mirroring `NotificationsService#processDeliveries()`'s existing manual-batch-job pattern — this codebase has no cron infrastructure, so every batch operation here is admin-triggered rather than scheduled.

## Backend

- Migration `20260621131836_p2p_due_reminders` — a single additive column.
- New endpoint wired into the existing `AdminController` alongside the P2P oversight endpoint from Slice 35.

## Web

Added a "Send due reminders" button to the existing "P2P loans oversight" panel.

## Live Verification

- Created a real agreement due within 24 hours, accepted it (disbursing funds), then triggered the reminders endpoint: confirmed `remindersSent: 1`, then immediately re-ran it and confirmed `remindersSent: 0` (idempotency working). Confirmed the borrower's actual notification feed contains the exact reminder message with the correct outstanding amount and due date.
- Browser: clicked the new "Send due reminders" button on the live oversight panel and confirmed it correctly reported `0` (since the one eligible agreement had already been reminded in the API test moments earlier) — proving the idempotency guard works through the UI path too, not just direct API calls.
- Full workspace typecheck and the API Jest suite both pass.

## Process Note

Hit the web dev server's Fast-Refresh thrashing instability (documented in Slices 23 and 35) again during this verification — a clean `preview_stop`/`preview_start` resolved it immediately, same as before. This is now a well-established, quick fix whenever browser interactions during active file editing produce no visible response.

## Scope Notes

Installment schedules (the other half of the "deeper P2P" request) were deliberately deferred to a separate slice — it requires a real schema change (a new `P2PInstallment` model and reworking the lump-sum repayment flow into scheduled payments) rather than the single-column addition this slice needed, and is a meaningfully larger scope than fit alongside trade credit and this reminder feature in the same pass.
