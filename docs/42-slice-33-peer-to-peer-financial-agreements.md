# Slice 33: Peer-to-Peer Financial Agreements (Web)

Date: 2026-06-21

## Why

First slice of the second roadmap use case (docs/21-roadmap-future-use-cases.md, "Peer-To-Peer Financial Agreements"): *"Person A wants to lend Person B money... Assist NG does not lend money. Assist NG provides trust infrastructure."* This is a genuinely new domain — separate from rotational contribution groups and cooperatives — but it reuses the platform's existing trust infrastructure rather than building parallel rails: identity-verified users, the existing wallet system for actual fund movement, and the existing notification/audit pipeline.

## Design

- **Assist NG never holds or lends money.** Disbursement (lender → borrower) and repayment (borrower → lender) are both just ordinary wallet transfers between the two parties' own wallets, using the exact same `WalletsService#recordTransaction()` ledger writer every other financial flow on this platform uses (deposits, withdrawals, contributions, payouts).
- **MVP scope: lump-sum, not an installment plan.** One principal + interest amount, repayable in full (in one or more partial payments) by a single due date. An installment schedule is a natural follow-up, not this slice.
- **Balance enforcement at the right moments**: proposing a loan never checks balances (the lender might not have funds yet, or might fund their wallet before the borrower responds). Accepting checks the *lender's* balance (since accepting triggers disbursement). Repaying checks the *borrower's* balance and rejects repaying more than the outstanding balance.
- **Default is a manual evaluation, not automatic**: mirrors `CyclesService`'s existing evaluate() pattern — either party can call `POST /:id/evaluate`, which only flips the agreement to `DEFAULTED` if the due date has actually passed and the balance isn't fully repaid. No background cron job in this MVP.

## Schema

- `P2PAgreementStatus` (`PROPOSED`/`ACTIVE`/`DECLINED`/`CANCELLED`/`COMPLETED`/`DEFAULTED`).
- `P2PAgreement`: `lenderId`, `borrowerId`, `principalAmount`, `interestAmount`, `totalRepayable`, `repaidTotal`, `purpose`, `dueAt`, `status`, `disbursementTransactionId`, plus timestamps for each lifecycle transition.
- `P2PRepayment`: tracks each individual repayment (supports partial repayments before full settlement).
- New audit actions: `P2P_AGREEMENT_PROPOSED`, `P2P_AGREEMENT_ACCEPTED`, `P2P_AGREEMENT_DECLINED`, `P2P_AGREEMENT_CANCELLED`, `P2P_REPAYMENT_MADE`, `P2P_AGREEMENT_COMPLETED`, `P2P_AGREEMENT_DEFAULTED`.
- Migration `20260621062023_p2p_financial_agreements` — purely additive.

## Backend

New `P2PAgreementsModule`/`Service`/`Controller`:
- `POST /api/p2p-agreements` — lender proposes (by borrower email).
- `POST /api/p2p-agreements/:id/respond` — borrower accepts (triggers disbursement) or declines.
- `POST /api/p2p-agreements/:id/cancel` — lender withdraws a still-pending proposal.
- `POST /api/p2p-agreements/:id/repay` — borrower makes a (partial or final) repayment; reaching `totalRepayable` auto-completes the agreement.
- `POST /api/p2p-agreements/:id/evaluate` — either party checks for overdue default.
- `GET /api/p2p-agreements/mine`, `GET /api/p2p-agreements/:id`.

## Web

New "Peer-to-peer loans" panel: a propose form (borrower email, principal, interest, due date, purpose) and "My loan agreements" listing both sides of every agreement the user is party to, with role-appropriate actions — Accept/Decline for a borrower with a pending proposal, Cancel for a lender with a pending proposal, an inline repayment amount + Repay button for an active borrower, and an Evaluate button once a due date has passed.

## Live Verification

- `scripts/smoke-p2p-agreements.sh`: proposing before the lender has funds succeeds (funds aren't checked until acceptance); accepting before funding correctly fails with the exact shortfall; depositing then accepting succeeds and disburses correctly (verified both wallets' balances moved by exactly the principal); repaying more than the outstanding balance is rejected; a partial repayment followed by a top-up and the final repayment correctly completes the agreement at exactly `outstanding: 0`; repaying an already-completed agreement correctly conflicts; and forcing a second agreement's due date into the past (direct SQL, simulating time passing) then calling evaluate correctly flips it to `DEFAULTED`.
- Browser: registered a fresh borrower, proposed a real loan through the live form as the signed-in admin (lender), confirmed it appeared as `PROPOSED` with a Cancel button; accepted it as the borrower via the API to simulate the other party; reloaded and confirmed the lender's view correctly updated to `ACTIVE` with the Cancel button gone (since cancellation only applies to still-pending proposals).
- Full workspace typecheck and the API Jest suite both pass.

## Scope Notes

- No mobile UI yet for P2P agreements — flagged as the natural next step, mirroring how cooperatives got web-first then mobile parity in Slices 25–27/32.
- No ATS (Assist Trust Score) integration yet: a defaulted or completed loan doesn't currently affect either party's trust score. That's a meaningful next slice if continuing this thread, since it's the actual "trust infrastructure" payoff the roadmap describes.
- "Authorized recovery process" from the roadmap description is intentionally not automated here — unlike rotational groups (which have built-in leverage via a member's own payout turn), there's no equivalent leverage for a P2P default. A lender can manually file a report via the existing Reports & Compliance system (Slice 28) against a defaulting borrower if they choose to escalate.
