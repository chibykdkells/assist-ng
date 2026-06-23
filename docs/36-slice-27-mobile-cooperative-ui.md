# Slice 27: Mobile Cooperative UI

Date: 2026-06-21

## Why

Mobile had zero cooperative UI — no create, list, detail, or invitation screens — despite the web admin dashboard having full support since Slices 25–26. This was the explicitly flagged gap at the end of the previous slice.

## What Changed

`apps/mobile/App.tsx`:
- New API functions: `listCooperatives`, `createCooperative`, `getCooperativeDetail`, `inviteCooperativeMember`, `listMyCooperativeInvitations`, `respondToCooperativeInvitation`.
- New state: `cooperatives`, `selectedCooperative`, `myCooperativeInvitations`, plus controlled-input state for the create-cooperative form (name, legal name, registration number, TIN, certificate reference) and the invite-by-email field.
- `loadDashboard()` now also fetches cooperatives and the user's pending invitations on login, and preloads the first cooperative's detail (mirroring how it preloads the first active group).
- New handlers: `onSelectCooperative`, `onCreateCooperative`, `onInviteCooperativeMember`, `onRespondToCooperativeInvitation`.
- New `CooperativesCard` component (mirrors the existing `GroupsCard` pattern): a pending-invitations panel with Accept/Decline, a selectable cooperative list with a verification-status pill, a detail panel (status, verification, registration number, member/group counts, role, rejection reason if any, and an admin-only invite-by-email form), and an always-visible create-cooperative form with all four legal fields.
- Mounted `CooperativesCard` in the dashboard right after `GroupsCard`.

## Scope Notes

Bulk member upload and the per-cooperative audit log viewer were deliberately kept web-only — those are admin/ops tooling, consistent with the existing split in this codebase where the web dashboard handles administrative surfaces (notification template management, platform-wide audit logs) and mobile handles the member-facing experience. Mobile gets create/list/detail/invite/accept-decline, which covers what an end user or cooperative admin needs from their phone.

## Verification

- `npm run typecheck -w @assist/mobile` and the full workspace typecheck both pass cleanly.
- Checked the live Expo Metro bundler logs (`preview_logs` on the running `mobile` server): both iOS and Android bundled successfully (681 modules, no errors) after this change. The only bundling failures in the log are pre-existing and unrelated — this is a native-only Expo app with no `react-native-web` setup, so the "Web" platform target was never expected to bundle.
- No live device interaction was performed in this session (no computer-use/device-screenshot tooling available here); confidence is from a clean typecheck plus a successful native bundle, consistent with how this codebase's other mobile-only additions have been verified when no device session is active.
