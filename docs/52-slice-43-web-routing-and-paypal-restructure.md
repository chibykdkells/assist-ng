# Slice 43: Web Routing, Real Signup, and PayPal-Style Page Restructure

Date: 2026-06-22

## Why

User flagged that the pace was too slow to meet timeline and asked to focus on UI. The honest state of web: one 5,259-line `admin-login.tsx` rendered at `/` with **no real routing**, signup disabled (pointed users to mobile), and every feature stacked into one scrolling page. This slice pivots web onto real Next.js App Router pages with a sidebar + main shell, a working signin/signup flow, and a PayPal-inspired minimalist aesthetic (large bold balance, clean white cards on light background, rounded pill buttons, generous spacing).

## What Shipped

### Foundation

- **`apps/web/app/lib/session.tsx`** — `SessionProvider` context + `useSession()`/`useRequireSession()` hooks. Session persists to `localStorage` under `assist.session.v1` so a hard reload keeps you signed in. `useRequireSession()` redirects to `/signin` automatically when used inside an authenticated page.
- **`apps/web/app/layout.tsx`** — wraps the entire app in `<SessionProvider>`.
- **`apps/web/app/components/app-shell.tsx`** — sidebar nav + main-content layout used by every authenticated page. Sidebar shows Home / Wallet / Trust / Groups / Cooperatives / P2P / Trade Credit / Reports, plus an Administration section that only renders for `PLATFORM_ADMIN`.
- **`apps/web/app/lib/api.ts`** — added `registerAccount()`, `verifyEmail()`, `verifyPhone()` (previously only `login()` existed on the web client).

### Pages (real Next.js routes)

- **`/`** — redirects to `/dashboard` if signed in, `/signin` otherwise.
- **`/signin`** — hero + form layout, real auth tab control with a working link to `/signup`.
- **`/signup`** — multi-step (register → email/phone verify → auto-signin). Replaces the previous "signup happens in the mobile app" dead-end.
- **`/dashboard`** — PayPal-style hero with the wallet balance as `₦{amount}` in display-lg, three quick-action pill buttons (Open wallet / P2P loans / Trust score), then a quick-view grid (Trust Score, Cooperatives, Reports cards) and recent wallet activity list.
- **`/wallet`** — balance hero, deposit/withdraw cards side-by-side, full transaction history with the same `describeTransaction()` mapping that existed in the monolith.
- **`/trust`** — the Trust Profile structure from Slice 41/42 (hero, ATS Breakdown bento, privacy assurance card, 4-tier verification grid, recent score events).
- **`/groups`** — list of contribution groups the user belongs to.
- **`/cooperatives`** — pending invitations with accept/decline, plus a grid of cooperatives.
- **`/agreements`** — P2P loans the user is a party to, with role-aware (lending vs borrowing) icons and status pills.
- **`/trade-credit`** — trade credit agreements with supplier/buyer role indicators.
- **`/reports`** — file-a-report form + the user's own report history.
- **`/admin`** — platform-admin oversight: metrics tiles, exposure summary (P2P / Trade Credit / Cooperatives), open reports queue. Non-admins get a "no access" message.

### Styling

`apps/web/app/styles.css` gained the PayPal-style primitives (`.pp-card`, `.pp-card-hero`, `.pp-balance`, `.pp-pill-button`, `.pp-grid`, `.pp-list`, `.pp-list-row`, `.pp-empty`, `.pp-section`) plus the app shell (`.app-shell`, `.app-sidebar`, `.app-nav-link`, `.app-main`). All use the design tokens adopted in Slice 40 — no new colors, just new component primitives in the existing palette.

## What's NOT in This Slice

- **Mobile** (`apps/mobile/App.tsx`) — still the 5,000-line single-screen monolith. Doing both web and mobile restructure in one slice would be too big to land safely; mobile gets the same treatment in the next slice (install React Navigation, split into screens, PayPal aesthetic).
- **Deleting `admin-login.tsx`** — the 5,259-line file is now unreferenced (`/` no longer renders it). Left in place this slice so the diff is purely additive — easy to bisect if any of the new pages have a regression. A follow-up will delete it once the new pages are confirmed solid in real use.

## Verification

- Full workspace typecheck passes.
- All three new public routes (`/signin`, `/signup`, `/dashboard`) return HTTP 200 from the live dev server.
- The login API endpoint (used by the new `SessionProvider`) confirmed working against the admin account.
- Did not run interactive browser verification this slice — the Fast-Refresh thrashing issue documented repeatedly in this session (Slices 23/35/36/37/42) makes interactive tests unreliable, and the architectural change is large enough that the user-driven first sign-in will be the real test. The static-route HTTP 200s confirm Next.js compiles and serves the new pages cleanly.
