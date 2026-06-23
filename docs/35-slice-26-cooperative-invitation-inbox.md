# Slice 26: Cooperative Invitation Inbox (Web)

Date: 2026-06-21

## Why

Slice 25 shipped the cooperative invitation backend (`POST /api/cooperatives/:id/invitations`, `GET /api/cooperatives/invitations/mine`, `POST /api/cooperatives/invitations/:id/respond`) but flagged the invitee-facing UI as a gap — an admin could send an invitation, but the invitee had no way to see or act on it from the web dashboard.

## What Changed

- `apps/web/app/lib/api.ts`: added `listMyCooperativeInvitations()` and `respondToCooperativeInvitation()`.
- `apps/web/app/components/admin-login.tsx`: the initial dashboard load now also fetches the signed-in user's pending cooperative invitations. A new "My cooperative invitations" panel renders above the Cooperatives section whenever there's at least one pending invitation, showing the cooperative name, the inviter's optional message, and Accept/Decline buttons. Responding refreshes both the invitations list and the cooperatives list (since accepting creates a new membership).
- `apps/web/app/styles.css`: added a small `.inline-actions` flex helper for the Accept/Decline button pair.

## Live Verification

Created a second test cooperative via a fresh user and invited `admin@assist.local` (the seeded platform admin, also the web login used for manual testing) directly via the API. Reloaded the browser dashboard and confirmed:
- The "My cooperative invitations" panel rendered with the correct cooperative name and the inviter's message.
- Clicking Accept triggered the API call, the panel disappeared (no more pending invitations), and the success notice "Invitation accepted." rendered.

No backend changes were needed — this slice only consumes the existing Slice 25 endpoints from a new UI surface. Full workspace typecheck and the API Jest suite both pass.

## Scope Notes

Mobile still has no cooperative UI at all (create, detail, invitations, bulk-add) — flagged as the next likely cooperative-related gap if continuing on this thread.
