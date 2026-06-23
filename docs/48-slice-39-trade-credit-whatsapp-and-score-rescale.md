# Slice 39: Trade Credit WhatsApp Invite and Assist Trust Score Rescale (0–100)

Date: 2026-06-21

## Why

Two follow-up requests: (1) extend Slice 38's borrower WhatsApp invite to trade credit, since the same need applies — a supplier inviting a buyer to sign — and (2) change the Assist Trust Score from its old 300–900 scale to a 0–100 scale.

## Trade Credit WhatsApp Invite

Identical pattern to Slice 38's P2P invite, reusing `NotificationsService#sendWhatsAppMessage()` directly:

- `TradeCreditAgreement` gained `buyerPhone`, `buyerWhatsappOptIn`, `whatsappInviteSentAt`.
- `CreateTradeCreditAgreementDto` gained optional `buyerPhone` (`@IsPhoneNumber()`) and `buyerWhatsappOptIn`.
- `TradeCreditService#propose()` now fetches the supplier's name and, if both a phone number and the opt-in flag are present, sends: *"Dear [buyer's first name], [Supplier's name] is inviting you to sign a trade credit agreement on Assist NG for the sum of [credit amount]. Click the link below to get started, or ignore if you didn't have this conversation with [supplier's name]."* — same template shape as the P2P version, with "loan agreement" swapped for "trade credit agreement" and "lender" for "supplier."
- Web: the trade-credit propose form gained the same phone field + WhatsApp checkbox as the P2P form, and the agreement list shows "WhatsApp invite sent" inline.
- Mobile is out of scope for this slice — trade credit has no mobile UI at all yet (deferred since Slice 37), so there's nothing to add it to there.

## Assist Trust Score Rescale (0–100)

Previously: base 500, clamped to [300, 900], with component contributions sized for that range (identity trust 0–200, contribution reliability -200 to +350, community trust -100 to +150).

Now: base 50, clamped to **[0, 100]**, with every component proportionally rescaled:

| Component | Old range | New range |
|---|---|---|
| Base | 500 | 50 |
| Identity trust (by verification level) | 0 / 80 / 140 / 200 | 0 / 10 / 15 / 20 |
| Contribution reliability | -200 to +350 | -25 to +35 |
| Community trust | -100 to +150 | -10 to +15 |
| Overall clamp | 300–900 | **0–100** |

`financialStabilityScore` and `walletDisciplineScore` remain reserved at `0` (unused placeholders, unchanged from before). The `AssistScore.score` column's default also moved from `500` to `50` for consistency, though in practice `recalculate()` always overwrites it with a freshly computed value on every read — existing users' previously-stored 300–900-scale scores get silently replaced the next time their score is read or an event is recorded, with no explicit backfill migration needed.

No other code referenced the old scale as a hardcoded number (checked both the web and mobile UI for assumptions like "out of 900" — none existed), so this was a contained change to a single service.

## Schema

Migration `20260621203317_trade_credit_whatsapp_and_score_rescale` — purely additive/default-only: two new nullable/defaulted columns on `TradeCreditAgreement`, and an `ALTER COLUMN ... SET DEFAULT` on `AssistScore.score`. No destructive changes, no backfill needed.

## Live Verification

- `scripts/smoke-trade-credit-whatsapp-and-score-rescale.sh`: confirmed the trade credit WhatsApp invite sends the exact message template with real names/amount substituted; confirmed a second proposal without opt-in doesn't send a duplicate; confirmed a fresh user's score correctly recalculates to exactly `50` (the new baseline) under the new formula.
- Checked the platform admin's score (an account with many accumulated trust events from this session's extensive testing) recalculates to `64` — comfortably within the new `[0, 100]` bound, confirming the clamp and component scaling work correctly under real accumulated history, not just a fresh-user baseline.
- Browser: confirmed the Trust Score panel renders `64` live (matching the API); registered a fresh buyer, proposed a real trade credit agreement through the live form with the phone field and WhatsApp checkbox filled in, confirmed the success notice and inline "WhatsApp invite sent" tag, and confirmed the buyer's actual notification body matched the template exactly.
- Full workspace typecheck and the API Jest suite both pass.
