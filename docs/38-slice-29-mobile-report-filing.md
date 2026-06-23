# Slice 29: Mobile Report Filing

Date: 2026-06-21

## Why

Flagged as a scope note at the end of Slice 28: the web admin dashboard got a full "Reports & compliance" panel (file + track), but mobile had no way to file a report at all, only to receive the resolution notification passively. Mobile member-facing parity for filing (not the admin triage queue, which stays web-only per the established admin/member split).

## What Changed

`apps/mobile/App.tsx`:
- New API functions `createReport()` and `listMyReports()`.
- New state: `myReports`, `reportCategory`, `reportDescription`.
- `loadDashboard()` now also fetches the user's own report history on login.
- New `onFileReport()` handler with the same 10-character minimum validation as the backend.
- New `ReportsCard` component: a row of category chips (FRAUD / PAYMENT_DISPUTE / HARASSMENT / MISCONDUCT / OTHER), a description field, a file button, and a "My reports" list with status pills and resolution notes once closed — mirrors the web panel's content, minus the admin queue.
- New styles: `categoryChipsRow`, `categoryChip`, `categoryChipActive`, `categoryChipText`, `categoryChipTextActive`.

## A Real Bug Caught By Live Verification

Initially imported `reportCategories` (a value export, not just a type) directly from `@assist/shared`, mirroring the type-only imports already used throughout this file. `tsc --noEmit` passed cleanly — but checking the live Metro bundler logs (`preview_logs` on the running `mobile` server) showed a hard bundling failure:

```
Unable to resolve module @assist/shared from App.tsx
```

This codebase's mobile app had never previously imported a *value* (not just a `type`) from the shared workspace package — every existing import was `type`-only, which TypeScript erases before bundling, so Metro never had to resolve the actual module. A value import requires Metro to actually resolve and bundle `@assist/shared`'s compiled output, which it cannot do in this monorepo's current Metro config. `tsc` didn't catch this because type-checking and bundling are different resolution passes.

Fixed by defining the five-category array as a local `const` in `App.tsx` instead of importing it, with a comment explaining why. Re-verified by stopping/restarting the `mobile` Metro server and directly requesting the compiled bundle (`curl http://localhost:8081/node_modules/expo/AppEntry.bundle?platform=ios&dev=true`) — confirmed HTTP 200, the local `reportCategories` constant present in the output, and zero `Unable to resolve` errors.

## Verification

- `npm run typecheck -w @assist/mobile` and the full workspace typecheck pass.
- Live bundle check (see above) confirms the actual Metro compile succeeds, not just the type-checker — this is the same bundling-vs-typechecking distinction worth remembering for any future runtime (non-type-only) import from `@assist/shared` into the mobile app.
- No live device interaction performed (no device-screenshot tooling active this session).
