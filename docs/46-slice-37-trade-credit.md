# Slice 37: Trade Credit (Web)

Date: 2026-06-21

## Why

Third roadmap use case, started per request: *"Suppliers can evaluate buyers before offering goods on credit, using the buyer's ATS profile and verification level instead of informal reputation"* (docs/21-roadmap-future-use-cases.md). This is the explicit point of the feature — a supplier shouldn't have to rely on word-of-mouth to decide whether to extend credit; they can check a real trust profile instead.

## Design — The Key Structural Difference From P2P Agreements

Trade credit reuses almost the entire shape of `P2PAgreementsService` (propose → respond → repay → complete/default → reminders → oversight), but with one deliberate difference: **accepting an agreement never moves wallet funds.** In a P2P loan, accepting triggers a real disbursement because cash changes hands. In trade credit, the supplier hands over *goods*, off-platform — there's nothing for Assist NG to disburse. Only the resulting repayment obligation (buyer owes the supplier for goods already received) is tracked here, and *that* repayment is a real wallet transfer, identical to P2P's.

The buyer-lookup endpoint (`GET /api/trade-credit/buyer-lookup?email=`) is the feature's actual differentiator: any user can look up a prospective buyer's Assist Score, confidence level, and verification level before proposing — deliberately returning only that summary, not the buyer's full trust-event history, which stays private to the buyer.

## Schema

- `TradeCreditAgreementStatus` (same six states as `P2PAgreementStatus`).
- `TradeCreditAgreement`: `supplierId`, `buyerId`, `goodsDescription`, `creditAmount`, `repaidTotal`, `dueAt`, `status`, plus the same lifecycle timestamps and `reminderSentAt` as P2P (built in from the start this time, rather than as a follow-up slice).
- `TradeCreditRepayment`: identical shape to `P2PRepayment`.
- New audit actions: `TRADE_CREDIT_AGREEMENT_PROPOSED/ACCEPTED/DECLINED/CANCELLED`, `TRADE_CREDIT_REPAYMENT_MADE`, `TRADE_CREDIT_AGREEMENT_COMPLETED/DEFAULTED`.
- Migration `20260621141414_trade_credit` — purely additive.

## Backend

New `TradeCreditModule`/`Service`/`Controller`: `GET /buyer-lookup`, `POST /`, `GET /mine`, `GET /:id`, `POST /:id/respond`, `POST /:id/cancel`, `POST /:id/repay`, `POST /:id/evaluate`. Platform-admin oversight and due-reminders endpoints added to the existing `AdminController` (`GET /admin/trade-credit`, `POST /admin/trade-credit/send-due-reminders`), mirroring P2P's Slice 35/36 endpoints exactly.

ATS integration ships in this same slice (not a follow-up, learning from how P2P needed Slice 34 separately): completing on time records `ON_TIME_PAYMENT` (+5/+2), defaulting records `DEFAULT` (-20) — on the buyer only, same reasoning as P2P (the supplier choosing to extend credit and being repaid isn't a signal about the supplier's own reliability).

## Web

New "Trade credit" panel: a buyer-lookup field (shows name, Assist Score, confidence, verification level), a propose form (buyer email, goods description, credit amount, due date), and "My trade credit agreements" with role-appropriate actions (Accept/Decline, Cancel, Repay, Evaluate) — same UI pattern as the P2P panel. New "Trade credit oversight (platform admin)" panel mirroring the P2P oversight panel, including its own "Send due reminders" button.

## Live Verification

- `scripts/smoke-trade-credit.sh`: confirmed the buyer-lookup returns the correct trust profile; confirmed **zero wallet movement** at both proposal and acceptance (the core structural difference from P2P) by checking the buyer's balance stayed at 0 through both steps; confirmed repaying without funds is correctly rejected; confirmed a full repayment moves exactly the credit amount to the supplier and completes the agreement; confirmed the buyer's ATS score shows the correct `+5 ON_TIME_PAYMENT`; ran a second agreement through the default path (forced overdue via direct SQL) and confirmed `-20 DEFAULT` on top of the existing `+5`; confirmed platform-admin oversight aggregates the exposure correctly.
- Browser: signed in as the platform admin, confirmed both the "Trade credit" panel and "Trade credit oversight" panel render with the exact real data from the smoke test (1 defaulted, 1 completed, correct exposure summary), then used the live buyer-lookup field to look up a real buyer and confirmed it displayed their actual score (`485`), confidence (`MEDIUM`), and verification level (`LEVEL_0`).
- Full workspace typecheck and the API Jest suite both pass.

## Process Note

Hit the same web dev-server Fast-Refresh thrashing instability as Slices 23/35/36 multiple times during this verification — each time resolved with a clean `preview_stop`/`preview_start`. This is now a thoroughly-confirmed, quick fix for this recurring issue whenever browser interactions during active file editing produce no visible response.

## Scope Notes

- No mobile UI yet for trade credit — following the same sequencing P2P used (web first, mobile as a follow-up).
- Installment schedules remain deferred for both P2P and trade credit, as noted in Slice 36 — both still use lump-sum repayment by a single due date.
