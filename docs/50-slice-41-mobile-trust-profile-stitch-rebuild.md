# Slice 41: Mobile Trust Profile Rebuild from Stitch Layout

Date: 2026-06-22

## Why

First concrete UI build following the Stitch project's layouts/structure (Slice 40 adopted only the color/typography *tokens*; this slice follows an actual screen's *structure*). All 67 Stitch screens are mobile-width designs, confirming this design work targets the mobile app — consistent with the established web-is-admin/mobile-is-member-facing split.

## Scope Decision

Stitch's screens use bottom tab navigation (Home/Trust/Groups/Profile); our mobile app is a single scrolling stack of cards with no navigation library. Asked the user how far to take this — chose **"restyle content only, no nav change"**: rebuild each screen's internal structure to match Stitch within the existing single-scroll architecture, no new dependency (no React Navigation, no SVG/chart library for the literal circular gauge either — approximated with a plain circular badge instead).

## What Was Pulled From Stitch

Fetched the real HTML for the "ATS Trust Profile (100-pt Scale)" screen directly (`curl`, not `WebFetch` — WebFetch summarizes/interprets content through a model rather than returning raw markup, which loses the actual class names and structure needed to rebuild it). The screen is a self-contained Tailwind-CDN page; the CDN script (`cdn.tailwindcss.com`) is explicitly a prototyping-only build per Tailwind's own docs, so its exact markup wasn't ported — only its layout structure and section hierarchy.

Structure pulled in:
1. **Hero**: tier badge (dot + label) → large score callout → caption → confidence pill.
2. **ATS Breakdown bento**: a primary-colored card with three metrics (Identity / Reliability / Community), each with a value and a progress bar.
3. **Privacy Assurance card**: icon badge + reassurance copy.
4. **Verification Framework grid**: one card per tier (Level 0–3) showing completed/current/locked state.
5. (Kept from the existing component, not in the Stitch screen) the recent-events strip.

## Implementation

- `apps/mobile/App.tsx` gained a `theme` constant object with the same "Secure Infrastructure" token values adopted into web in Slice 40 — used for this rebuilt component only; the rest of the file's literal colors remain a planned follow-up (same caveat noted in Slice 40 for web's gradual migration).
- `ScoreCard` (function name kept to avoid touching its one call site) was rebuilt with the five sections above, using **real data** throughout: the verification-tier grid is driven by `score.score.verificationLevel` (computing completed/active/locked per tier), the breakdown bars use the actual `identityTrust`/`contributionReliability`/`communityTrust` component values clamped against their real max ranges (20/35/15, matching Slice 39's rescale), and the privacy copy states a true fact about this codebase (NIN/BVN are never stored raw — an existing standing guardrail, not new copy invented for this UI).

## Verification

- Mobile typecheck and full workspace typecheck pass.
- Restarted Metro and curled the compiled iOS bundle directly: HTTP 200, zero `Unable to resolve` errors, new component code (`trustGaugeCircle`, `verificationTierCard`, `trustBreakdownCard`) confirmed present in the compiled output. Live Metro logs show iOS bundling 694 modules successfully — the only bundling failure logged is the long-standing, expected `Web` target failure (no `react-native-web` configured; this is a native-only app and that target was never expected to work).
- API tests unaffected (no backend changes this slice).

## Scope Notes

This slice covers one screen's structure (Trust Profile). The other ~65 screens with content already built (Dashboard, Cooperative Dashboard, Business Dashboard, Dispute Center, Recovery flows, etc.) remain on the older mobile layout for now — restyling each is its own bounded follow-up, to keep changes reviewable rather than one giant rewrite.
