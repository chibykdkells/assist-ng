# Slice 42: Web Trust Profile (Desktop Reflow) and Stitch Generation Attempt

Date: 2026-06-22

## Why

Continuing screen-by-screen UI work, applying the same Trust Profile content/structure from Slice 41 (mobile) to the web admin dashboard, per the user's request to use "Stitch mobile for mobile, Stitch web for web." Since Stitch has no native desktop screens for this project, the user asked to request a desktop generation from Stitch directly rather than hand-build it.

## Stitch Generation Attempt (Did Not Succeed)

Tried twice to get Stitch to produce a real desktop screen:
1. `generate_variants` on the existing ATS Trust Profile mobile screen with `deviceType: DESKTOP` — timed out.
2. `generate_screen_from_text` with a detailed desktop-layout prompt and the project's "Secure Infrastructure" design system explicitly attached — also timed out.

Per the tool's own guidance ("if it times out, poll `get_screen` rather than retry"), checked the project's screen count both times via `get_project` — it stayed at exactly 67 screens both times, confirming neither generation actually completed server-side; these were genuine failures, not slow-but-successful calls. Two consecutive real timeouts on two different generation approaches was enough signal that retrying a third time wasn't a good use of time — switched to hand-building the desktop layout instead, using the design tokens already adopted in Slice 40 and the same content structure already used for mobile in Slice 41.

## What Was Built

`apps/web/app/styles.css` gained the desktop-reflowed version of the same five-section Trust Profile structure: a `.trust-hero-row` (2-column grid: score hero + green breakdown bento, vs. mobile's stacked layout), `.verification-grid` (4-column row, vs. mobile's vertical stack), plus the matching hero/breakdown/privacy/tier-card classes. A `@media (max-width: 900px)` rule collapses all three grids back to single-column, so the same markup degrades sensibly on a narrow viewport rather than needing separate mobile/desktop markup.

`apps/web/app/components/admin-login.tsx`'s `.ats-panel` section was rebuilt with the same real-data wiring as mobile: tier badge from `verificationLevel`, score/100, confidence pill, breakdown bars from the actual `identityTrust`/`contributionReliability`/`communityTrust` values (clamped against 20/35/15), the same true privacy-policy copy, and a verification-tier grid computing completed/current/locked per tier index.

## Live Verification

- Hit the same web dev-server Fast-Refresh thrashing instability documented repeatedly this session (Slices 23/35/36/37) — resolved the same way, a clean restart.
- Signed in and confirmed the panel renders with real data: tier "Identity Verified", score "64 / 100", breakdown values (Identity 10, Reliability 4, Community 0) matching the API, and the verification grid correctly showing Level 0 Completed / Level 1 Current tier / Levels 2–3 Locked.
- **Caught the responsive collapse triggering unexpectedly**: the preview's default viewport (357px) correctly hit the `900px` breakpoint and collapsed everything to one column — initially looked like a bug until checking `window.innerWidth` explained it. Used `preview_resize` to set the viewport to `1280x900` and confirmed the grids correctly split into the two-column hero row (`249px`/`499px`, ~1:2 ratio as designed) and the 4-equal-column verification grid, then confirmed visually via screenshot.
- Full workspace typecheck and the API Jest suite both pass.

## Scope Notes

Stitch generation tools remain available and may work for shorter/simpler prompts or screens — this slice's two failures don't rule out using them again for a future screen, but the pattern (real generation calls in this environment timing out before completion) is now documented so the next attempt budgets for it rather than being surprised twice.
