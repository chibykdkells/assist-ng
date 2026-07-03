# Slice 44: Mobile Navigation Shell Extraction

Date: 2026-07-01

## Why

Slice 43 moved web from a monolithic page into routed, PayPal-style product pages. Mobile still had the same structural problem: `apps/mobile/App.tsx` held the navigation model, tab rendering, overflow menu, screen branches, API calls, and feature cards in one large file. This slice starts the mobile restructure without adding a navigation dependency or changing app behavior.

## What Shipped

- Added `apps/mobile/src/navigation.tsx` as the first extracted mobile module.
- Added `apps/mobile/src/theme.ts` as the shared mobile design-token source for extracted modules.
- Added `apps/mobile/src/screens/utility-screens.tsx` for the first extracted screen branches (`SettingsScreen`, `SupportScreen`).
- Added `apps/mobile/src/screens/wallet-screen.tsx` and switched the Wallet tab to render the extracted component.
- Moved reusable mobile shell UI into `MobileTabBar` and `MobileOverflowMenu`.
- Centralized navigation-related types (`MobileTab`, `MobileTabDef`, `CatTone`) for future screen extraction.
- Centralized `catBadgeStyle()` in the navigation module so tab and transaction badge styling no longer has to live in the app monolith.
- Rewired `App.tsx` to use the extracted tab bar and overflow menu components while preserving the existing role-based tab behavior.
- Rewired `App.tsx` to render extracted Settings and Support screens.
- Redesigned the trade-credit create flow from the supplied Create Trade Agreement reference while preserving Assist NG brand tokens:
  - Web `/trade-credit` now has a business-only create-agreement workspace with buyer lookup, customer details, repayment terms, trust/risk side cards, and a consent/submit footer.
  - Mobile trade credit now opens with a branded New Trade Agreement card before the agreement list.
- Continued the same reference set into the follow-on states:
  - Web trade credit now shows an executed-agreement confirmation after successful generation, including status, ledger reference, due date, signatories, and action buttons.
  - Web trade credit now includes a digital invoice review panel with invoice preview, Trust Score/risk summary, parsed invoice amount, and generate/edit actions.
  - Mobile trade credit now includes matching agreement-generated and invoice-review cards.

## What Did Not Change

- No API behavior changed.
- No new Expo or React Navigation dependency was introduced.
- Most screen branches still live in `App.tsx`; this is the first structural step, not the full screen split.
- The existing role-tab data remains in `App.tsx` for now because that block contains legacy non-ASCII/mojibake symbols; moving it cleanly is safer after the shell components are verified.

## Verification

- Mobile typecheck passes from `apps/mobile`.
- Full root workspace typecheck passes.
- Web `/trade-credit` returns HTTP 200 from the local dev server.
- Metro root returns HTTP 200 on port `8081`.
- Later HTTP probes for `/trade-credit` and Metro returned no response, likely because the dev servers had stopped; typechecks still pass.
- Metro root responds on `http://127.0.0.1:8081`.
- A full Android bundle fetch from Metro timed out in the tool window, so the remaining verification step is to reload the app in Expo Go and confirm the tab bar and overflow menu still navigate correctly.

## Next

Continue the mobile restructure by extracting the authenticated screen branches one at a time:

1. Home/dashboard screen
2. Wallet screen
3. Trust profile screen
4. Groups/cooperatives screens
5. Lending/trade credit/report screens
