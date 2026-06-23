# Slice 34: P2P Assist Trust Score Integration and Mobile UI

Date: 2026-06-21

## Why

Flagged at the end of Slice 33: peer-to-peer agreements moved real wallet funds but had zero effect on either party's Assist Trust Score — missing the actual "trust infrastructure" payoff the roadmap describes. Also flagged: no mobile UI, despite ordinary individual users (real lenders/borrowers) being the actual audience for this feature.

## ATS Integration

`AssistScoreEvent` already had nullable `groupId`/`cycleId` specifically so it could represent non-group trust signals — no schema change needed. `P2PAgreementsService` now records an event on the borrower's score (not the lender's — choosing to lend and being repaid isn't a signal about the *lender's* reliability the way repaying a debt is for the borrower):

- Fully repaying an agreement records `ON_TIME_PAYMENT`, `+5` points if repaid by the due date, `+2` if repaid late but before anyone called `evaluate()` to mark it defaulted.
- An agreement evaluated to `DEFAULTED` records `DEFAULT`, `-20` points.

No new UI work was needed on web — the existing ATS panel already renders `assistScore.events` generically by `eventType`/`points`, so the new P2P events display automatically.

## A Real Bug Found During Verification (Not Introduced By, But Surfaced By, This Slice)

Tried to verify the ATS integration by logging into the **web** dashboard as the actual borrower test account (a plain `INDIVIDUAL_USER`, not an admin). The dashboard loaded but every panel populated with data showed empty — "No loan agreements yet," no Trust Score panel at all — despite the same account correctly returning real data when queried directly via the API.

Root cause: `admin-login.tsx`'s initial data load (`onSubmit`) calls `getAdminOverview()` as the *first* item in one large `Promise.all` alongside everything else (wallet, cooperatives, reports, P2P agreements, notifications, audit logs, notification template management). `GET /api/admin/overview` is gated to `PLATFORM_ADMIN`/`COOPERATIVE_ADMIN` on the API — any other role gets a `403`, which rejects the whole `Promise.all` and skips every subsequent `set...()` call. The resulting error lands in a state variable (`error`) that's only rendered on the pre-login screen, which is already past by the time the session is set — so the failure is completely invisible.

This was **not fixed**, for an architectural reason rather than a time-budget one: this web app is `AdminLogin` — its own UI says "Admin sign in" / "administration workspace" — and per this project's established convention (web is admin tooling, mobile is the member-facing app), ordinary individual users were never supposed to authenticate here in the first place. Most of the *other* calls in that same `Promise.all` (audit logs, notification template management, delivery ops) are *also* admin-gated, so partially patching just the overview call wouldn't actually fix the dashboard for non-admin users — it would just trade one invisible failure for another. A real fix means deciding whether this dashboard should serve non-admin users at all, which is a product decision, not a quick patch — flagging it here rather than papering over it with a partial change.

**The actual fix**: add the P2P UI to mobile, where ordinary individual users already successfully log in and operate today (every other member-facing feature in this session — wallet, cooperatives, governance, reports — followed the same path).

## Mobile UI

New `P2PLoansCard`, mirroring web's panel: a list of agreements (lending vs. borrowing, status pill, role-appropriate Accept/Decline/Cancel/Repay/Evaluate controls) and a propose-agreement form. New mobile API functions: `proposeP2PAgreement`, `listMyP2PAgreements`, `respondToP2PAgreement`, `cancelP2PAgreement`, `repayP2PAgreement`, `evaluateP2PAgreement`. Due date is a plain text field (`YYYY-MM-DD`), matching the existing pattern for date-of-birth entry elsewhere in this file — no native date picker dependency was already present to build on.

## Verification

- Full workspace typecheck and the API Jest suite both pass.
- ATS integration verified directly against real data: ran the full P2P smoke test (one agreement completed on time, one forced into default), then queried the borrower's `/users/me/assist-score` and confirmed exactly two events — `ON_TIME_PAYMENT +5` and `DEFAULT -20` — netting `contributionReliability: -15`, with both events correctly showing `groupId: null, cycleId: null`.
- Mobile bundle verified directly: restarted Metro, curled the compiled `AppEntry.bundle` for iOS, confirmed HTTP 200, zero `Unable to resolve` errors, and the new mobile code present in the compiled output.
- Re-ran the full P2P smoke test against the final state to confirm no regression from any of this slice's changes.
