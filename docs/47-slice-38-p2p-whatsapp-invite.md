# Slice 38: P2P Borrower WhatsApp Invite

Date: 2026-06-21

## Why

User request: when a lender sets up a P2P agreement, they should be able to submit the borrower's phone number, and — if that number is on WhatsApp — the platform sends the borrower an invite message: *"Dear [borrower's first name], [Lender's name] is inviting you to sign a loan agreement on Assist NG for the sum of [loan amount]. Click the link below to get started, or ignore if you didn't have this conversation with [lender's name]."*

## Design

- `borrowerPhone` and `borrowerWhatsappOptIn` are captured on `P2PAgreement` at proposal time — the lender *asserts* the number is reachable on WhatsApp (there's no real WhatsApp Business API integration to verify this; consistent with every other "mock" financial action in this codebase).
- `WHATSAPP` was added to the existing `NotificationChannel` enum, but deliberately **not** wired into the generic per-user-preference delivery pipeline (`buildDeliveryStubs`, the queued delivery processor, the admin-curated template system). This invite is a one-off message triggered by *another user's* action (the lender), not a routine notification the recipient subscribed to — so it doesn't belong in the same flow as "did this user opt into SMS notifications." A new `NotificationsService#sendWhatsAppMessage()` method creates the `Notification` row directly and marks its `NotificationDelivery` `SENT` immediately (provider `STUB-WHATSAPP`), mirroring how every other mocked financial/delivery action in this codebase completes instantly rather than queuing.
- `whatsappInviteSentAt` makes the send idempotent and gives the UI something to display ("WhatsApp invite sent") — same fire-once pattern as `reminderSentAt` from Slice 36.
- The link in the message is a mock placeholder (`https://assist.ng/agreements/{id}`) since there's no real public frontend URL configured in this codebase yet.

## Schema

- `NotificationChannel` gained `WHATSAPP`.
- `P2PAgreement` gained `borrowerPhone`, `borrowerWhatsappOptIn` (default false), `whatsappInviteSentAt`.
- Migration `20260621145542_p2p_whatsapp_invite` — additive only.

## Backend

- `CreateP2PAgreementDto` gained optional `borrowerPhone` (validated with `@IsPhoneNumber()`, same validator used for registration) and `borrowerWhatsappOptIn`.
- `P2PAgreementsService#propose()`: now also fetches the lender's name, stores the phone/opt-in on the agreement, and — only if both a phone number *and* the opt-in flag are present — sends the WhatsApp invite and stamps `whatsappInviteSentAt`.

## Web & Mobile

Both propose-agreement forms gained a "Borrower phone (optional)" field and a WhatsApp opt-in control (a checkbox on web, a toggle button on mobile, matching each platform's existing patterns) that's disabled until a phone number is entered. Both "My loan agreements" lists show "WhatsApp invite sent" inline once one has gone out, and both success messages distinguish "...and a WhatsApp invite was sent to the borrower" from the plain proposal confirmation.

## Live Verification

- `scripts/smoke-p2p-whatsapp-invite.sh`: confirmed a phone + opt-in proposal stores `borrowerWhatsappOptIn: true` and `whatsappInviteSentAt`, and the borrower's notification feed contains the exact requested message template with the real lender name and loan amount substituted in; confirmed the underlying `NotificationDelivery` row has `channel: WHATSAPP, status: SENT, provider: STUB-WHATSAPP`; confirmed a second proposal *without* opt-in does not send a duplicate invite (count stays at exactly 1).
- Browser: registered a fresh borrower, proposed a real loan through the live web form with the phone field and WhatsApp checkbox filled in, confirmed the success notice correctly said "...and a WhatsApp invite was sent," confirmed the new agreement row showed "WhatsApp invite sent" inline, and confirmed the borrower's actual notification body matched the requested template exactly with the real names and amount substituted.
- Full workspace typecheck and the API Jest suite both pass. Mobile bundle verified directly via Metro curl (HTTP 200, zero resolution errors, new code present in the compiled output).

## Scope Notes

This is P2P-only for now — trade credit (Slice 37) doesn't have a borrower-phone/WhatsApp-invite feature yet, since the request was specific to lending agreements. Adding the same capability there would be a small, consistent follow-up reusing this exact pattern (`buyerPhone`/`buyerWhatsappOptIn` on `TradeCreditAgreement`) if wanted.
