# Debtor Conversion Funnel — Getting Non-Users onto Assist Without Selling

Most debtors will meet Assist for the first time as the name at the bottom of a
WhatsApp message asking them to pay. This document is the system for turning
those debtors into account holders without ever sounding like marketing.

## The core principle

**The debt pulls them in; the record keeps them.** A debtor has three natural
motivations we can serve, in this order:

1. **Verify** — "is this debt record accurate?" (protection)
2. **Be recognised** — "I paid; I want that to count for something" (fairness)
3. **Benefit** — "my payment history can get me credit" (self-interest)

Marketing language ("join thousands of users!", "download now!") serves none of
these. Utility language ("review this record", "claim your payment record")
serves all three.

## Tone rules (enforced in code, not just style)

1. **Every message speaks in the business's voice about the debt.** Assist is
   infrastructure — like "via WhatsApp Business". It never talks about itself
   in the body of a message.
2. **Reminders carry zero pitch.** A person being asked for money is at their
   most defensive; any CTA there reads as pressure. Footer stays at
   "Sent via Assist" — nothing more.
3. **Convert at positive moments only.** The pitch line appears exactly once,
   at the bottom, after good news:
   - **Payment receipt** (best moment — they just did the right thing)
   - **Debt fully settled** (the "certificate" moment)
   - Never on: proposal, reminder, overdue notice, dispute.
4. **One line, always framed as theirs.** "Your payment record is kept safely
   on Assist… claim it" — the record already exists and belongs to them;
   registering just picks it up. No urgency, no scarcity, no exclamation
   marks in the CTA.
5. **Always offer the out.** Invitation messages end with "if you didn't have
   this arrangement, you can ignore this message." Trust is the product;
   pushiness is the one thing that breaks it.

## The lifecycle and its copy

| Moment | Channel | Voice | CTA |
| --- | --- | --- | --- |
| Debt documented | WhatsApp invite | Business: "X has recorded a credit agreement with you… review the details and confirm they are correct" | Review link only — accuracy check, not signup |
| Due soon / overdue | WhatsApp reminder | Business: amount, what for, due date, "kindly settle" | None. Footer: "Sent via Assist" |
| Payment recorded | WhatsApp receipt | Business: "Payment received — thank you… remaining balance ₦Y" | One line: claim your payment record — good history builds a trust score that helps you access credit |
| Fully settled | WhatsApp receipt | Business: "This debt is now fully settled. Thank you for paying on record." | Same single claim line |

## The mechanism under it: invited placeholder accounts

Implemented in slice form (July 2026):

- When a supplier documents a debt for someone not on Assist, `propose()`
  creates a **placeholder user** (`isPlaceholder: true`, `invitedAt`, unusable
  password) from the buyer's email + phone + name. The debt attaches to a real
  user id from day one.
- Every notification, agreement, reminder, repayment, and trust-score event
  accrues to that id while the debtor is still off-platform.
- When the debtor eventually registers with that email or phone, registration
  **claims** the placeholder (same id) — so their first login shows their
  history already there. "Your record was waiting for you" is the whole
  conversion promise, made literal.
- The claim line in receipts links to signup; the invited buyer's WhatsApp
  invite links to the agreement view.

## Why this converts

The debtor's first session isn't an empty app asking them to "get started" —
it's their own debts, their own payments, and a trust score already in motion.
The product demonstrates its value before asking for anything. And every
receipt they receive while unregistered is another proof that the record is
real, fair, and theirs to take.

## Guardrails

- A supplier recording a false payment or debt is always visible to the buyer
  (in-app notification + the review link), with the reports/dispute module as
  recourse.
- Placeholder accounts cannot log in (non-bcrypt password sentinel) and hold
  no wallet. They exist only to anchor history.
- With mocked OTP, claiming is not yet identity-proven — real OTP delivery
  (Termii/Twilio) must land before launch so only the true owner of the phone
  or email can claim a record.
