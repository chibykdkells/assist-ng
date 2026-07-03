# Assist NG Session Notes

Date: 2026-06-15

## Current State

The Assist NG project has been converted from the PDF roadmap into an execution-ready monorepo scaffold.

Created so far:

- Product and execution documentation in `docs/`
- `docs/20-slice-12-user-created-groups.md` documents the user-created group slice.
- Root monorepo config
- API app scaffold in `apps/api`
- Web admin app scaffold in `apps/web`
- Mobile app scaffold in `apps/mobile`
- Shared packages in `packages/shared`, `packages/ui`, and `packages/config`
- Any authenticated user can create a contribution group; the creator becomes the group admin and remains an active contributing/receiving group member.
- Admin fee payment method is now member-chosen during join consent. Group admins set only admin fee on/off and amount; members choose `TOP_UP` or `DEDUCT_FROM_PAYOUT`.

## Important Context

Assist NG is a financial trust, contribution, and cooperative infrastructure platform.

The MVP should be built side by side in thin slices:

1. Registration and authentication
2. Wallet and identity verification
3. Group creation and joining
4. Contributions and payout tracking
5. Trust Score
6. Enforcement, recovery, governance, notifications, and audit logs

Current working slice:

- Slice 1: Registration and Authentication is working end to end for admin login.
- Moving next into Slice 2 foundation: Wallet and Identity Verification.

Primary Slice 1 reference:

- `docs/07-slice-1-registration-auth.md`

## Dependency Install Status

Dependencies are installed for the reduced root workspace: API, web, shared, config, and UI.

What happened previously:

- `npm` was blocked by Windows PowerShell script policy.
- `npm.cmd` worked, but full install was very slow.
- Full install timed out repeatedly.
- `bcrypt` native install failed, so it was replaced with `bcryptjs`.
- Partial `node_modules` folders were created and then removed to keep the workspace clean.

Use this Windows-safe command first:

```bash
npm.cmd install -w @assist/api -w @assist/web -w @assist/shared -w @assist/config -w @assist/ui --no-audit
```

Mobile dependency installation is deferred until mobile screens are actively being built, because Expo and React Native add a large dependency graph. The root workspace currently includes API, web, and packages only; `apps/mobile` remains scaffolded but should be installed separately from its folder.

Current install status:

- `npm.cmd install --no-audit --ignore-scripts --prefer-offline` succeeded after mobile was removed from root workspaces.
- Prisma client generation succeeded after allowing Prisma to download its Windows query engine binary.
- API typecheck passed.
- Web typecheck passed.
- Shared typecheck passed.
- Config typecheck passed.
- UI typecheck passed.
- API production build passed.
- Web production build passed.
- Web admin login UI has been added.
- Web login now calls `NEXT_PUBLIC_API_URL` and expects the shared API envelope.
- Mobile Slice 1 auth preview has been added in `apps/mobile/App.tsx`.
- Shared auth response types have been added.
- API error responses now use the shared envelope shape.
- Protected `/api/auth/me` endpoint and JWT guard have been added.
- Role-based guard foundation has been added.
- Token refresh endpoint has been added.
- Protected `/api/admin/overview` has been added for platform/cooperative admins.
- Platform admin seed script has been added.
- Docker is not installed or not available on PATH, so local Postgres and migrations were not run in this environment.
- PostgreSQL runtime is now configured using the installed local PostgreSQL 15 service.
- `assist` database and `assist` role have been created.
- Prisma migration `000001_init` has been applied.
- Platform admin seed has run successfully.
- Runtime smoke test passed for `/api/health`, `/api/auth/login`, `/api/auth/me`, and `/api/admin/overview`.
- Local API dev now uses `set PORT=3007&& ts-node src/main.ts` to avoid stale Nest CLI output paths and stuck processes on ports `3000`, `3002`, `3003`, `3004`, `3005`, and `3006`.
- Current local API port is `3007`; web is configured with `NEXT_PUBLIC_API_URL=http://localhost:3007/api`.
- Web login is now working against the local API.
- Slice 2 wallet and identity verification backend foundation has been added.
- Wallet and verification Prisma models/migration have been added.
- Protected `/api/wallets/me`, `/api/wallets/create`, `/api/verifications/me`, and `/api/verifications/identity` endpoints have been added.
- Prisma migration `000002_wallet_verification` has been applied.
- Wallet creation and identity verification smoke test passed on port `3003`.
- Smoke test confirmed `storedSensitiveData.nin` is `false`.
- Web admin dashboard now exposes Slice 2 wallet creation/status and mock identity verification actions.
- Web Slice 2 dashboard typecheck passed.
- Web Slice 2 dashboard production build passed.
- Slice 3 group backend foundation has been added.
- Group Prisma models/migration have been added for groups, group members, and join consents.
- Protected `/api/groups`, `/api/groups/:id`, `/api/groups/:id/join-consent`, `/api/groups/:id/join`, and `/api/groups/:id/start` endpoints have been added.
- Prisma migration `000003_groups` has been applied.
- Group creation/list/detail smoke test passed on a fresh API runtime using port `3004`.
- Admin overview metrics now read real user, pending verification, and active group counts.
- Web admin dashboard now exposes Slice 3 group creation, group list/detail summary, and start action.
- Web group API client functions have been added for create/list/detail/start.
- Web Slice 3 dashboard typecheck passed.
- Web Slice 3 dashboard production build passed.
- Local env files and web fallback API URL now point at `http://localhost:3005/api`.
- Slice 3 invitation and join-request backend workflow has been added.
- Group invitation and group join request Prisma models/migration have been added.
- Protected `/api/groups/:id/invitations`, `/api/groups/:id/join-requests`, and `/api/groups/:id/join-requests/:requestId/review` endpoints have been added.
- Prisma migration `000004_group_invites_requests` has been applied.
- Invitation/request smoke test passed on a fresh API runtime using port `3005`.
- Web admin group detail now includes invite-by-email, pending invitation count, and pending join-request review actions.
- Web/API/shared checks passed after the invitation/request workflow.
- Frontend inspection: the web app itself is healthy; `next dev -p 3001` starts in the foreground and web typecheck/build pass. The reason it was not opening is that no Next process was staying alive on `3001` when launched through hidden/background commands in this managed shell.
- Working dev-server launch method from Codex is WMI process creation, not `Start-Process`, because `Start-Process`, `cmd /k`, visible PowerShell, and PowerShell jobs did not keep npm/Node processes alive from this managed shell.
- API is running on `3006` with Node PID `22140`.
- Web is running on `3001` with Next PIDs `33032` and `32040`.
- `http://localhost:3006/api/health` returns ok, and `http://localhost:3001` returns 200.
- Protected cycle route sanity check returns `Missing bearer token`, confirming the current Slice 4 API routes are loaded.
- Slice 4 contribution cycle backend foundation has been added.
- Contribution cycle, contribution payment, and payout Prisma models/migration have been added.
- Protected `GET /api/groups/:groupId/cycles`, `GET /api/cycles/:cycleId`, `POST /api/cycles/:cycleId/contributions/pay`, and `POST /api/cycles/:cycleId/payouts/process` endpoints have been added.
- Prisma migration `000005_contribution_cycles` has been applied.
- Starting a group now creates cycle 1 automatically.
- Contribution/payout smoke test passed on a fresh API runtime using port `3006`.
- Web admin dashboard now exposes Slice 4 contribution cycle tracking inside group detail.
- Web group detail now shows cycle state, collection progress, expected/collected totals, recipient, payment rows, and payout status.
- Web admin can trigger a mock contribution payment for the signed-in admin and process payout when the cycle reaches `READY_TO_PAY`.
- Web Slice 4 dashboard typecheck passed.
- Web Slice 4 dashboard production build passed.
- Live web/API check passed after Slice 4 UI update: `http://localhost:3001` returns 200 and `http://localhost:3006/api/health` returns ok.
- ATS backend foundation has been added.
- Assist score and assist score event Prisma models/migration have been added.
- Protected `GET /api/users/me/assist-score` and `GET /api/admin/users/:id/assist-score` endpoints have been added.
- Prisma migration `000006_assist_scores` has been applied.
- Successful contribution payments now record an ATS event and recalculate the user's score.
- Web admin dashboard now shows a Trust Score panel with score, confidence, identity trust, contribution reliability, and recent events.
- ATS smoke test passed: admin score moved from `580` to `582` after an `ON_TIME_PAYMENT` event.
- Live authenticated ATS check passed on `3007`: admin score `582`, confidence `MEDIUM`, one event.
- Web admin group detail now includes a member list with per-member Trust Score lookup.
- Admin member score lookup uses protected `GET /api/admin/users/:id/assist-score`.
- Contribution payment duplicate handling now returns a clear conflict when the member has already paid for the cycle with a different idempotency key.
- Web/API checks passed after member score and payment hardening: web typecheck, web production build, API typecheck, and API production build.
- API was restarted on port `3007` with refreshed code; `GET /api/health` returns ok.
- Live authenticated admin member-score check passed on `3007`: admin score `582`, confidence `MEDIUM`, one event.
- Mobile member-facing dashboard has been upgraded from the Slice 1 preview to a live API-backed flow.
- Mobile now supports sign in, group selection, active-group preference, current cycle status, collection progress, member payment action, Trust Score card, recent ATS events, and refresh/sign-out controls.
- `apps/mobile/package.json` now points `@assist/shared` at the local `file:../../packages/shared` package so mobile can install while it remains outside the root workspace.
- Mobile dependency install completed after an initial timeout, and mobile typecheck now passes.
- Live mobile data check passed on `3007`: selected active group `ATS Flow Group 8643861`, status `ACTIVE`, cycles `1`.
- API now listens on `0.0.0.0` so physical phones on the same Wi-Fi can reach the backend.
- Current phone-facing API URL in `apps/mobile/App.tsx` is `http://192.168.100.4:3007/api`.
- Expo mobile dev server is running from `apps/mobile` and waiting on `http://localhost:8081`.
- Mobile was upgraded from Expo SDK 51 to SDK 54 to match the current Expo Go app on Android/iOS.
- Current mobile runtime package set: Expo `54.0.35`, React `19.1.0`, React Native `0.81.5`, TypeScript `5.9.3`.
- Mobile SDK 54 typecheck passes and Metro starts cleanly on `http://localhost:8081`.
- ATS contribution lifecycle handling has been expanded beyond on-time events.
- Protected `POST /api/cycles/:cycleId/evaluate` has been added for group admins to evaluate cycle status.
- Cycle evaluation now moves overdue collecting cycles into `GRACE`, moves expired grace cycles into `NEEDS_ATTENTION`, and records idempotent `DEFAULT` ATS events for unpaid active members.
- Recovery payments are now accepted while a cycle is in `NEEDS_ATTENTION`; if a default event exists for that member/cycle, successful payment records a `RECOVERY` ATS event.
- Contribution reliability scoring now allows negative ATS event movement, clamped from `-200` to `350`, so defaults can reduce the score and recovery can improve it.
- Web admin cycle cards now include an `Evaluate` action and a neutral dashboard notice for evaluation results.
- Mobile payment action now remains available in `NEEDS_ATTENTION` so members can make recovery payments.
- Checks passed after ATS lifecycle work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `POST /api/cycles/:cycleId/evaluate` is mapped.
- Safe live evaluate smoke test passed: a non-overdue cycle remained `COLLECTING`, next step `WAIT_FOR_COLLECTION`, recorded events `0`.
- Community trust signals slice has been added.
- Prisma migration `000007_community_trust_signals` adds current per-group peer signals and new ATS event audit types `COMMUNITY_ENDORSEMENT` and `COMMUNITY_CONCERN`.
- Protected `POST /api/groups/:id/members/:targetUserId/community-trust-signals` has been added.
- Active group members can record one current peer signal per target member per group; self-signals are blocked.
- Current community signals now drive the ATS `communityTrust` component: endorsement `+5`, concern `-10`, clamped from `-100` to `150`.
- Community ATS audit events are recorded for visibility, but contribution reliability now excludes community events so peer signals do not distort payment reliability.
- Web admin group member rows now include Score, Endorse, and Concern actions, plus a compact current signal list in group detail.
- Prisma client generation and migration deploy succeeded for community trust signals.
- Checks passed after community trust work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `POST /api/groups/:id/members/:targetUserId/community-trust-signals` is mapped.
- Live community signal smoke test passed: admin endorsed `ATS Member` in `ATS Flow Group 8643861`, community trust moved `0 -> 5`, score became `585`.
- Audit logs and notification foundation slice has been added.
- Prisma migration `000008_audit_notifications` adds immutable append-only `AuditLog` records and user `Notification` records.
- Protected admin audit endpoint has been added: `GET /api/admin/audit-logs`.
- Protected notification endpoints have been added: `GET /api/notifications` and `POST /api/notifications/:id/read`.
- Audit records are emitted for wallet creation, identity verification, group creation/start, contribution payment, cycle evaluation, default, recovery, payout, and community trust signal actions.
- Notifications are emitted for group start, contribution payment/recovery, grace/default events, payout completion, and community trust signals.
- Web admin dashboard now includes compact Notifications and Audit trail panels.
- Prisma client generation and migration deploy succeeded for audit/notification foundation.
- Checks passed after audit/notification work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `GET /api/admin/audit-logs`, `GET /api/notifications`, and `POST /api/notifications/:id/read` are mapped.
- Live smoke test passed: community signal emitted audit log and notification records; database counts are `AuditLogs=1`, `Notifications=1`.
- Notification inbox polish and auth/session audit coverage have been added.
- Prisma migration `000009_auth_audit_actions` adds audit action values for `TOKEN_REFRESHED`, `EMAIL_VERIFIED`, and `PHONE_VERIFIED`.
- Auth now records audit events for user registration, login, token refresh, email verification, and phone verification.
- Web admin operations panel now has a manual refresh action and refreshes audit/notification data after wallet, identity, group, cycle, payout, and community-trust actions.
- Mobile member dashboard now includes a notification inbox with unread count and mark-read action.
- Checks passed after inbox/auth-audit work: Prisma generate, migration deploy, shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms auth, audit, and notification routes are mapped.
- Live auth audit smoke test passed: latest audit actions include `TOKEN_REFRESHED` and `USER_LOGIN`.
- Phone-facing API health remains ok at `http://192.168.100.4:3007/api/health`; database counts are now `AuditLogs=4`, `Notifications=1`.
- Admin notification/audit filters and mobile notification detail states have been added.
- `GET /api/admin/audit-logs` now supports `action`, `targetType`, `actorUserId`, and bounded `take` query filters.
- `GET /api/notifications` now supports `type`, `status=read|unread`, and bounded `take` query filters while keeping unread count scoped to the user.
- Shared notification/audit option constants were added for UI dropdowns.
- Web admin operations panels now expose notification type/status filters and audit action/target-type filters.
- Mobile notification inbox rows now open a detail state with created/read metadata, close action, and mark-as-read from the detail view.
- Checks passed after filter/detail work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms notification and audit routes are mapped.
- Live filter smoke test passed: `GET /api/admin/audit-logs?action=USER_LOGIN&take=3` returned `USER_LOGIN` audit rows, and `GET /api/notifications?status=unread&take=3` returned a valid filtered notification response.
- Notification preferences, delivery-channel stubs, and export-ready audit views have been added.
- Prisma migration `000010_notification_preferences_delivery` adds `NotificationPreference`, `NotificationDelivery`, `NotificationChannel`, and `NotificationDeliveryStatus`.
- New authenticated endpoints were added: `GET /api/notifications/preferences` and `PATCH /api/notifications/preferences`.
- Notification creation now creates delivery attempt stubs for `IN_APP`, `EMAIL`, `SMS`, and `PUSH`; disabled channels are recorded as `SKIPPED`, enabled stub channels as `QUEUED` with provider integration pending.
- Audit log responses now include export column metadata, actor name/email, and metadata payloads for CSV-ready admin views.
- Web admin audit panel now shows actor/time context and can export the current filtered audit view to CSV.
- Mobile member dashboard now includes notification delivery-channel preference toggles.
- Prisma generate and migration succeeded for notification preferences/delivery.
- Checks passed after preference/export work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `GET/PATCH /api/notifications/preferences` are mapped.
- Live preference/audit smoke test passed: admin preference update changed `emailEnabled` from `false` to `true`, and audit response returned 8 export columns with actor email.
- Provider adapter interfaces and a background notification delivery processor have been added.
- Stub adapters now exist for `IN_APP`, `EMAIL`, `SMS`, and `PUSH`; they return deterministic provider references without calling external providers.
- `NotificationDeliveryProcessor` runs in the API process every 30 seconds and moves queued delivery attempts to `SENT` or `FAILED`.
- New admin endpoint added: `POST /api/notifications/deliveries/process`, protected for `PLATFORM_ADMIN` and `COOPERATIVE_ADMIN`.
- Web admin notification panel now has a Process action for delivery attempts and shows per-channel delivery statuses on notification rows.
- Mobile notification detail now shows delivery attempt status and provider information per channel.
- Checks passed after delivery processor work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `POST /api/notifications/deliveries/process` is mapped.
- Live delivery processor smoke test passed: endpoint returned a valid result with `processed=0`, `sent=0`, `failed=0`, `skipped=0` for the current empty admin notification queue.
- Admin delivery operations view, delivery filters, retry support, and metrics have been added.
- New admin endpoint added: `GET /api/notifications/deliveries`, with `channel`, `status`, and bounded `take` filters plus aggregate delivery metrics.
- New admin endpoint added: `POST /api/notifications/deliveries/:id/retry`, which safely requeues only failed delivery attempts.
- Shared delivery operation response types and UI filter constants were added for channels and statuses.
- Web admin now loads delivery metrics with the operations data, shows a Delivery ops panel, filters delivery attempts by channel/status, and exposes Retry for failed attempts.
- Checks passed after delivery operations work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms `GET /api/notifications/deliveries` and `POST /api/notifications/deliveries/:id/retry` are mapped.
- Live delivery operations smoke test passed: delivery list and failed-status filter returned valid metrics and empty delivery arrays for the current data set.
- Seeded/demo notification delivery data and automated delivery tests have been added.
- `apps/api/prisma/seed.ts` now creates a demo admin notification with `SENT`, `QUEUED`, `SKIPPED`, and `FAILED` delivery attempts when delivery demo data is missing.
- API Jest configuration was added for TypeScript specs.
- Unit coverage was added for delivery listing filters/metrics, failed-attempt retry behavior, non-failed retry rejection, queued delivery processing, and processor busy-state handling.
- Test command passed: `npm.cmd test -w @assist/api` with 2 suites and 5 tests.
- Checks passed after seed/test work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Seed command passed: `npm.cmd run prisma:seed -w @assist/api`.
- Live seeded delivery operations smoke test passed: delivery list returned 4 attempts with metrics `sent=2`, `skipped=1`, `failed=1`, `queued=0`; failed-status filter returned 1 attempt.
- Notification delivery provider configuration docs and environment-driven adapter selection have been added.
- New `NotificationDeliveryConfig` reads provider modes from `NOTIFICATION_IN_APP_PROVIDER`, `NOTIFICATION_EMAIL_PROVIDER`, `NOTIFICATION_SMS_PROVIDER`, and `NOTIFICATION_PUSH_PROVIDER`.
- Provider modes now support `STUB`, `LOG`, and `DISABLED`; disabled providers skip newly-created delivery stubs or fail queued attempts with a clear provider-disabled error.
- Delivery processor interval and batch size now read `NOTIFICATION_DELIVERY_INTERVAL_MS` and `NOTIFICATION_DELIVERY_BATCH_SIZE`.
- Notification delivery stubs now record the configured provider name instead of a generic `STUB` value.
- Added docs page: `docs/08-notification-delivery-providers.md`, linked from `README.md`.
- API tests now cover provider config and disabled adapter behavior; test command passed with 3 suites and 7 tests.
- Checks passed after provider-config work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms notification delivery routes are mapped.
- Live delivery processor smoke test passed after restart: process endpoint returned a valid response and delivery metrics remained available for 4 seeded attempts.
- Notification template rendering and localized message copy have been added.
- New `NotificationTemplateService` renders template keys with `en-NG` fallback copy and channel-specific SMS variants.
- Templated notifications now store rendered in-app title/body plus `templateKey`, `templateLocale`, and `templateVariables` metadata for delivery-time re-rendering.
- Delivery processing now re-renders copy per channel when template metadata is present, while preserving stored title/body as fallback.
- Group, contribution, ATS default, community signal, recovery, grace-period, and payout notifications now use template keys instead of raw inline copy.
- Added docs page: `docs/09-notification-templates.md`, linked from `README.md`.
- API tests now cover template rendering; test command passed with 4 suites and 9 tests.
- Checks passed after template work: shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms notification routes are mapped.
- Live notification delivery smoke test passed after restart: delivery list returned 4 attempts with valid metrics.
- Admin-facing notification template preview and test-send workflow have been added.
- New admin endpoints added: `POST /api/notifications/templates/preview` and `POST /api/notifications/templates/test-send`.
- Template preview renders selected template key, channel, locale, and JSON variables without creating records.
- Template test-send creates a test notification for the signed-in admin and queues one delivery attempt for the selected channel.
- Shared API types/constants now expose notification template keys and preview/test-send response shapes.
- Web admin now includes a Template test operations panel with template/channel selectors, locale input, JSON variables, Preview, Send test, and rendered preview output.
- Checks passed after template preview/test-send work: API tests, shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; startup log confirms template preview and test-send routes are mapped.
- Live template preview/test-send smoke test passed: `GROUP_STARTED` rendered SMS copy and created one SMS delivery attempt for the signed-in admin.
- Notification template catalog view and variable hints have been added.
- New admin endpoint added: `GET /api/notifications/templates/catalog`, returning default locale, supported locales, template descriptions, supported channels, variable hints, and sample variables.
- `NotificationTemplateService` now exposes catalog metadata for all 8 current template keys.
- Shared API types now include `NotificationTemplateCatalogResponse` and catalog entry metadata shapes.
- Web admin template tester now loads the catalog, shows template descriptions, supported channels, variable hints, and auto-fills sample JSON variables when the selected template changes.
- API tests now cover catalog variable hints; test command passed with 4 suites and 10 tests.
- Checks passed after template catalog work: API tests, shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`.
- Live template catalog smoke test passed: catalog returned 8 templates, default locale `en-NG`, and variable hints for `GROUP_STARTED`.
- Notification template audit events and admin test-send history have been added.
- Prisma migration `000011_notification_template_audit_actions` adds audit actions `NOTIFICATION_TEMPLATE_PREVIEWED` and `NOTIFICATION_TEMPLATE_TEST_SENT`.
- Template preview now records an audit log for the signed-in admin without creating a notification.
- Template test-send now records a dedicated audit log and creates a test notification for the signed-in admin.
- New admin endpoint added: `GET /api/notifications/templates/test-sends`, returning recent test-send notifications with delivery attempts.
- Web admin now loads and displays recent template test sends in the Template test panel.
- Prisma generate and migration succeeded for template audit actions.
- Checks passed after template audit/history work: API tests, shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`.
- Live template audit/history smoke test passed: preview rendered `GROUP_STARTED` SMS copy, test-send created a notification, history returned rows, and audit logs recorded `NOTIFICATION_TEMPLATE_TEST_SENT`.
- Admin notification template history filters and export evidence have been added.
- `GET /api/notifications/templates/test-sends` now supports `templateKey`, `channel`, `status`, and `take` filters.
- Template test-send history responses now include enriched `history` rows with template key, locale, delivery attempts, and API-provided export columns.
- Web admin Template test panel now includes history template/channel/status filters, Apply, and CSV Export for test-send evidence.
- Checks passed after template history filter/export work: shared typecheck, API typecheck, web typecheck, and web production build.
- Updated API was restarted on `3007`.
- Live filtered history smoke test passed: `GROUP_STARTED` + `SMS` returned enriched history rows and export columns.
- Web dev is running at `http://localhost:3001`.
- Mobile Expo/Metro is running at `http://localhost:8081`.
- Notification template versioning/draft workflow has been added.
- Prisma migration `000012_notification_template_versions` adds `NotificationTemplateVersion`, `NotificationTemplateVersionStatus`, and audit actions for draft creation and approval.
- Prisma migration `20260616210004_notification_template_versions` contains Prisma's generated index-name normalization after applying the hand-written version table migration.
- New admin endpoints added: `GET /api/notifications/templates/versions`, `POST /api/notifications/templates/versions`, and `POST /api/notifications/templates/versions/:id/approve`.
- Approved template versions now override built-in template copy for live preview/test-send/delivery on the matching template key, locale, and channel.
- Web admin Template test panel now supports draft title/body entry, version status filtering, version list, and approving draft versions.
- Checks passed after template versioning work: API typecheck, shared typecheck, web typecheck, and web production build.
- Updated API was restarted on `3007`.
- Live draft/approve smoke test passed: created and approved a `GROUP_STARTED` SMS draft, preview used the approved copy, then approved version 2 restored the expected live SMS copy.
- Notification template rollback and diff review have been added.
- Prisma migration `000013_notification_template_rollback_audit` adds audit action `NOTIFICATION_TEMPLATE_ROLLBACK_DRAFT_CREATED`.
- New admin endpoints added: `GET /api/notifications/templates/versions/:id/diff` and `POST /api/notifications/templates/versions/:id/restore-draft`.
- Rollback is safe-by-default: restoring an older approved version creates a new draft that still requires explicit approval before it changes live delivery copy.
- Web admin Template versions list now includes Review and Restore draft actions, plus a compact title/body diff panel.
- Checks passed after rollback/diff work: API typecheck, shared typecheck, web typecheck, and web production build.
- Updated API was restarted on `3007`.
- Live rollback/diff smoke test passed: diff compared approved versions, restore created draft version 3, and audit logs recorded `NOTIFICATION_TEMPLATE_ROLLBACK_DRAFT_CREATED`.
- Auth/register and verification QA pass is complete.
- Live auth smoke passed on API `3007`: `POST /api/auth/register` returned `VERIFY_EMAIL_AND_PHONE`, `POST /api/auth/verify-email` returned `VERIFY_PHONE`, and `POST /api/auth/verify-phone` returned `CREATE_WALLET` after both channels were verified.
- Shared auth response types now include `RegisterResponse` and `AuthVerificationResponse`.
- Mobile app now includes sign-in, account creation, and email/phone verification modes before the member dashboard.
- `docs/07-slice-1-registration-auth.md` now records the current implementation notes and mock verification behavior.
- Checks passed after auth/mobile onboarding work: API typecheck, shared typecheck, and mobile typecheck.
- Mobile wallet and identity onboarding actions have been added.
- Mobile signed-in dashboard now loads wallet status and verification status alongside groups, ATS, notifications, and notification preferences.
- Mobile onboarding card now supports wallet creation and identity verification using `/api/wallets/me`, `/api/wallets/create`, `/api/verifications/me`, and `/api/verifications/identity`.
- `docs/10-slice-2-wallet-verification.md` records Slice 2 wallet/identity implementation notes and smoke results.
- Checks passed after mobile wallet/identity work: API typecheck, shared typecheck, and mobile typecheck.
- Live wallet/identity smoke passed on API `3007`: fresh mobile-style member created an `ACTIVE` wallet, completed identity verification, reached `JOIN_GROUPS`, and confirmed NIN/BVN are not stored.
- Mobile group discovery/join actions have been added.
- Mobile signed-in dashboard now loads selected group detail and shows wallet, identity, consent, membership, and `canJoin` requirements.
- Mobile Groups card now supports storing join consent, direct join, and join request fallback for admin review.
- `docs/11-slice-3-mobile-group-join.md` records mobile group discovery/join implementation notes and smoke results.
- Checks passed after mobile group join work: API typecheck, shared typecheck, and mobile typecheck.
- Live mobile group smoke passed on API `3007`: fresh verified member selected `Assist NG Pilot Group`, had `canJoin = false` before consent, `canJoin = true` after consent, and direct join returned `VIEW_GROUP`.
- Mobile contribution-cycle readiness states have been added.
- Mobile now treats `COLLECTING`, `GRACE`, `NEEDS_ATTENTION`, and `READY_TO_PAY` as current cycle states.
- Mobile now shows a readiness panel when no payable/current cycle exists, including group status, membership status, cycle count, and next action.
- `docs/12-slice-4-mobile-cycle-readiness.md` records mobile cycle readiness implementation notes and smoke results.
- Checks passed after mobile cycle readiness work: API typecheck, shared typecheck, and mobile typecheck.
- Live readiness smoke passed on API `3007`: joined member in `Assist NG Pilot Group` has group status `OPEN`, `cycleCount = 0`, no active cycle states, and the mobile readiness state points to admin group start.
- Admin/web cycle readiness controls have been added.
- Web admin now explains why `Start group` is blocked or available and states that starting creates contribution cycle 1.
- Web admin now shows a cycle readiness panel when the selected group has no cycles.
- `docs/13-slice-5-admin-cycle-readiness.md` records admin cycle readiness implementation notes and smoke results.
- Checks passed after admin cycle readiness work: API typecheck, shared typecheck, web typecheck, and web production build.
- Live admin cycle smoke passed on API `3007`: `Assist NG Pilot Group` moved from `OPEN` with 2 members to cycle count `1`, first cycle state `COLLECTING`.
- Mobile member payment polish has been added.
- Mobile now stores the latest contribution payment response and shows a compact receipt on the current cycle card with status, amount, and next step.
- Mobile payment success text now distinguishes `PROCESS_PAYOUT` from ordinary collection wait states.
- `docs/14-slice-6-mobile-payment-polish.md` records mobile payment implementation notes and smoke results.
- Checks passed after mobile payment polish: API typecheck, shared typecheck, and mobile typecheck.
- Live payment smoke passed on API `3007`: joined member paid cycle 1 in `Assist NG Pilot Group`, payment returned `PAID`, cycle moved to `READY_TO_PAY`, latest notification was `Contribution paid`, and ATS refreshed to `582`.
- Admin payout processing and mobile payout-complete polish have been added.
- Admin web now shows a payout completion notice with payout status and amount.
- Mobile now keeps `PAYOUT_PENDING` and `PAID` cycles visible and shows payout status, payout amount, and completion timestamp.
- `docs/15-slice-7-payout-polish.md` records payout polish implementation notes and smoke results.
- Checks passed after payout polish: API typecheck, shared typecheck, web typecheck, mobile typecheck, and web production build.
- Live payout smoke passed on API `3007`: cycle 1 in `Assist NG Pilot Group` processed payout `COMPLETED`, moved to `PAID`, and member-side cycle fetch returned payout status `COMPLETED` with amount `NGN 9,900`.

## Next Engineering Step

Slice 12 (user-created groups, member-chosen admin fee payment method at join consent) is fully implemented: `JoinConsentDto.adminFeeMode` is captured on consent, stored on `GroupMember`, and `cycles.service.ts` uses each member's own `adminFeeMode` for fee calculation. Mobile exposes the choice; web remains admin-only and does not need it.

Live cycle-2-after-rollover smoke test has been added and passed.

- New script: `scripts/smoke-cycle2-rollover.sh` registers two fresh members, verifies them, creates wallets/identity, creates a 2-member group, runs cycle 1 to payout (triggering rollover), then runs cycle 2 to payout.
- Live run on API `3007`: cycle 1 collected `NGN 2,000` and paid out `NGN 1,980` to member A, rollover created cycle 2 with recipient B, cycle 2 collected/paid out identically, group moved to `COMPLETED` with `nextCycle: null`, `cycleSummary.totalCollected = 4000`, `cycleSummary.totalPaidOut = 3960`, `paidCycles = 2`.

Mono/Level 2 financial-profile verification is deliberately deferred for now per user direction.

Slice 13 (governance payout-order voting) has been added: see [docs/22-slice-13-governance-payout-order-voting.md](docs/22-slice-13-governance-payout-order-voting.md).

- `GroupMember.payoutOrder` is now assigned at group start and drives cycle recipient selection (replacing implicit join-order indexing).
- Governance proposal/vote endpoints implemented under `/api/groups/:groupId/governance/proposals` and `/api/governance/proposals/:proposalId`, with 50%+1 quorum, 24h voting window, max 2 extensions, and early decisive resolution.
- A member's payout slot locks the moment a cycle is created for them (not just on payout completion) — proposals can only reorder members who don't yet have a cycle.
- Live smoke test passed: `scripts/smoke-governance-proposal.sh` — 3-member group, admin proposes reordering the 2 remaining members, 2/3 approve votes resolve the proposal early (without waiting for the third vote or 24h), and cycle 2's recipient correctly reflects the new order while cycle 1 (already locked) is untouched.
- Checks passed: full workspace typecheck (api/web/shared/config/ui), API Jest suite (4 suites, 10 tests), API production build.
- Web and mobile UI for governance proposals and voting have been added.
- Web admin group detail now has a Governance panel: reorderable list (Up/Down) of members without a scheduled cycle, "Open vote" to create a proposal, live tally/state/deadline, Approve/Reject voting, and admin-only Extend 24h (capped at 2).
- Mobile member dashboard shows open/resolved governance proposals for the selected group with Approve/Reject voting; proposing stays web-first.
- Checks passed: full workspace typecheck (api/web/shared/config/ui), mobile typecheck, API Jest suite (4 suites, 10 tests), web production build.
- Live browser verification passed end-to-end against the running API/Postgres: created `scripts/setup-governance-ui-demo.sh` to seed a 3-member group where the platform admin is a real member, reordered the two unscheduled members via the web UI's Up/Down buttons, opened a vote, cast the admin's vote in the browser (tally updated to `1/2`, button flipped to disabled "Voted"), cast the second vote via the API as the other member, and confirmed the web UI refreshed to show `APPROVED`, `2/2 approve`, and the resolved order without a manual reload trigger beyond the normal vote-cast refresh.
- Mid-session note: Postgres had a brief outage that crashed the API dev process (`Can't reach database server at localhost:5432`); the service self-recovered and the API was restarted cleanly on `3007` with no data loss.
- `docs/22-slice-13-governance-payout-order-voting.md` updated with the UI and live-verification details.

Slice 13 (governance payout-order voting) is complete end to end: backend, web UI, mobile UI, and live verification.

Slice 14 (exceptional member exit) has been added — see [docs/23-slice-14-exceptional-member-exit.md](docs/23-slice-14-exceptional-member-exit.md).

- New `GovernanceProposalType.MEMBER_EXIT`, reusing the Slice 13 proposal/vote infrastructure with a 48-hour window (vs 24h for payout-order changes).
- `POST /api/groups/:groupId/governance/member-exit-proposals` (admin-only): pauses the group's active cycle to `MEMBER_EXIT_REVIEW` (already-existing unused `CycleState`), blocks targeting the current cycle's recipient, and opens a vote. `APPROVE` = continue without member (target removed, payoutOrder recalculated/compacted, paused cycle resumed); `REJECT` = terminate group (`status: CANCELLED`).
- Target member's name is snapshotted in the proposal payload (`targetUserName`) so it survives display correctly after removal.
- New audit actions `MEMBER_EXIT_PROPOSAL_CREATED`, `MEMBER_EXIT_MEMBER_REMOVED`, `GROUP_TERMINATED`; new notification template `MEMBER_EXIT_RESOLVED`.
- Web admin Governance panel is now type-aware (exceptional-exit cards show member/reason instead of proposed order, with relabeled "Continue without member" / "Terminate group" / "Extend 48h" buttons) plus a new "Propose exceptional member exit" form. Mobile renders the same proposals with matching relabeled vote buttons (no creation UI, web stays first for proposing).
- Checks passed: full workspace typecheck, mobile typecheck, API Jest suite, web production build.
- Live verification: `scripts/smoke-member-exit.sh` ran both outcomes against the real API/Postgres — continue-without-member (cycle paused → resolved → member removed, `memberCount` 3→2 → cycle resumed to `COLLECTING` with original recipient intact) and terminate-group (2/2 reject → group `CANCELLED`, no members removed). Also verified live in the browser preview against the "Governance UI Demo" group: card rendering, voting, and the `targetUserName` snapshot surviving removal.
- Mid-session note: had to stop/restart the API once to release the Prisma query-engine file lock before `prisma migrate dev` could run — this is expected when a dev server holds the same generated client.

This completes both governance proposal types referenced in the original spec (payout-order change and exceptional member exit).

Slice 15 (enforcement modes) has been added — see [docs/24-slice-15-enforcement-modes.md](docs/24-slice-15-enforcement-modes.md).

- `Group.enforcementMode` was selectable at creation but had zero effect: every group used a hardcoded 3-day grace period and a flat `-25` ATS default penalty. It now actually drives behavior per `docs/06`: Lenient (24h grace, -8 penalty), Standard (24h grace, -15 penalty), Strict (no grace, immediate default, -25 penalty).
- `cycles.service.ts#evaluate()` reads the group's `enforcementMode`, looks up `ENFORCEMENT_CONFIG`, and for `STRICT` groups skips the `COLLECTING -> GRACE` transition entirely (`graceEndsAt = dueAt`, no grace window).
- Scoped out "fixed late fee" for Standard mode: no doc specifies where that revenue should go (unlike platform fee), so implementing collection would mean inventing an unscoped financial flow. Documented as an open decision for later.
- Web admin group detail and mobile group/cycle card now both show an "Enforcement" row describing the active mode (previously selectable at creation but invisible afterward).
- Checks passed: full workspace typecheck, mobile typecheck, API Jest suite, web production build.
- Live verification: `scripts/smoke-enforcement-modes.sh` backdates cycle `dueAt`/`graceEndsAt` directly in Postgres via `psql` (to avoid waiting real days) and confirms both `STRICT` (immediate `-25` default, no grace) and `LENIENT` (24h grace, then `-8` default) against the real running API.

Slice 16 (payout order methods + late-fee destination) has been added — see [docs/25-slice-16-payout-order-methods-and-late-fees.md](docs/25-slice-16-payout-order-methods-and-late-fees.md).

- New `Group.payoutOrderMethod` (`FIXED_ORDER`/`RANDOM_DRAW`/`ADMIN_ASSIGNED`/`VOTING_BASED`) implements all four payout methods from `docs/01-master-product-spec.md` (previously only fixed/join-order existed). Distinct from the existing `PayoutMethod` field (group structure type, still locked to `ROTATIONAL`).
- `groups.service.ts#start()` now resolves the starting order via a new `resolveStartingPayoutOrder()`: random shuffle for `RANDOM_DRAW`, an admin-supplied `payoutOrder` array (now accepted on the start endpoint) for `ADMIN_ASSIGNED`, or an `APPROVED` governance proposal's order for `VOTING_BASED`.
- `VOTING_BASED` reuses Slice 13's governance proposal/vote machinery rather than building a new one: `governance.service.ts` now allows creating a `PAYOUT_ORDER_CHANGE` proposal on a still-`OPEN` group when its `payoutOrderMethod` is `VOTING_BASED`.
- Fixed a related correctness bug found while implementing this: `calculateCycleAmounts()` always read `started.members[0]` (join-order array) for cycle-1 fee-mode calculation; it now receives the actually-resolved order, so non-fixed methods get correct admin-fee-mode handling for the cycle-1 recipient.
- Late-fee destination (left open in Slice 15) is now defined: the platform, mirroring `platformFeeAmount` — tracked but never added to `payoutAmount`. `STANDARD` mode charges a flat `NGN 100` late fee on payments made during `GRACE`; new `ContributionPayment.lateFeeAmount` and `ContributionCycle.lateFeeTotalAmount` fields track it.
- Web group-creation form gained a "Payout order" select; the existing post-start reorder Up/Down UI (from Slice 13) is reused for the `ADMIN_ASSIGNED` pre-start case and the `VOTING_BASED` "Open vote" path now also works pre-start. Both web and mobile cycle cards show a "Late fees" row when non-zero.
- Checks passed: full workspace typecheck, mobile typecheck, API Jest suite, web production build.
- Live verification: `scripts/smoke-payout-order-methods.sh` ran all four payout-order methods plus the late fee against the real API/Postgres/`psql` — random draw produced a non-join-order recipient, admin-assigned correctly required and used an explicit order, voting-based correctly blocked starting until a pre-start vote resolved `APPROVED` then started with that order, and a `STANDARD`-mode late payment during `GRACE` correctly added `NGN 100` (`payment.amount = 1100`, `lateFeeAmount = 100`, `cycle.lateFeeTotalAmount = 100`).

Slice 17 (system-triggered recovery debit) has been added — see [docs/26-slice-17-system-triggered-recovery-debit.md](docs/26-slice-17-system-triggered-recovery-debit.md).

- Closes the last unimplemented piece of the Recovery Framework spec: previously "recovery" was only member-initiated voluntary re-payment; the system never debited anyone automatically.
- New `RecoveryAttempt` model + `RecoveryAttemptStatus` enum (migration `20260620101440_recovery_attempts`); new audit action `RECOVERY_ATTEMPT_RECORDED`.
- `cycles.service.ts#evaluate()` now attempts system recovery debit for `PREMIUM_TRUST` groups only (used as the available debit-mandate-equivalent signal, since Mono is deferred): eligible if the defaulted member already has a `COMPLETED` payout in the group, under 3 prior attempts, within 30 days of due date. Always triggered as a side effect of `evaluate()`, never a direct admin/member action — closest this synchronous system gets to "system-only."
- No UI work needed — fully automatic, surfaces through existing audit/notification panels.
- Checks passed: full workspace typecheck, API tests, API build.
- Live-verified: `scripts/smoke-recovery-debit.sh` — 2-member Premium Trust/Strict group, member A receives cycle-1 payout then defaults on cycle 2; calling `evaluate()` automatically defaults A (`-25`), then automatically recovers via system debit, moving the cycle straight to `READY_TO_PAY` with no action from A.

Pace note: per user request, moving faster — batching schema+service+migration+smoke-test+docs per slice in one continuous pass instead of pausing for live-browser UI verification on every change. Browser-level UI verification will still happen for slices that add new UI surface; backend-only slices (like this one) get an API-level smoke test instead.

Slice 18 (cooperative management foundation) has been added — see [docs/27-slice-18-cooperative-management-foundation.md](docs/27-slice-18-cooperative-management-foundation.md).

- New `Cooperative`/`CooperativeMember` models (migration `20260620102935_cooperatives`); `COOPERATIVE_ADMIN` role existed since early slices but had no entity to scope to until now.
- `POST /api/cooperatives`, `GET /api/cooperatives`, `GET /api/cooperatives/:id`, `POST /api/cooperatives/:id/members` (admin-only direct-add by email, not a full pending-invite flow — kept tight for this pass).
- `Group.cooperativeId` optional link; `groups.service.ts#create()` validates cooperative-admin membership when set.
- Deliberately just the foundation: no UI yet (shared types added so UI can start directly from typed responses), and existing admin endpoints gated by `COOPERATIVE_ADMIN` still behave platform-wide rather than scoped to a specific cooperative — that scoping is a follow-up, not done here.
- Checks passed: full workspace typecheck, API tests, API build.
- Live-verified: `scripts/smoke-cooperatives.sh` — non-member correctly blocked from viewing, admin adds a member, member then can view, admin creates a group under the cooperative, non-admin member correctly blocked from creating one, cooperative detail correctly lists its group.

Two backend-only slices (17, 18) shipped this pass without pausing for UI, per the "lay foundations first" direction.

Slice 19 (wallet transaction ledger) has been added — see [docs/28-slice-19-wallet-transaction-ledger.md](docs/28-slice-19-wallet-transaction-ledger.md).

- `Wallet.balanceCached` had existed since the earliest slices but was never written to anywhere; new `WalletTransaction` model + `WalletsService#recordTransaction()` now atomically updates it (migration `20260620105041_wallet_transactions`).
- Wired into `cycles.service.ts#pay()` (DEBIT), `#processPayout()` (CREDIT), and `#attemptSystemRecoveryDebits()` (DEBIT) — the three places money already moved without a ledger.
- New `GET /api/wallets/me/transactions` endpoint.
- Deliberately no balance enforcement (no blocking insufficient-funds checks) — every existing flow already ran as an unconditional mock movement and there's no deposit/top-up flow yet; enforcing now would be a much bigger behavior change than "add a ledger." Documented as an explicit follow-up.
- Checks passed: full workspace typecheck, API tests, API build.
- Live-verified: `scripts/smoke-wallet-ledger.sh` — two members start at balance 0, both go to -1000 after paying a contribution, the recipient's payout correctly brings them to 980 (-1000 + 1980), and the transaction history endpoint returns both entries correctly.

Three backend-only slices (17, 18, 19) shipped this pass.

Slice 20 (wallet balance enforcement and deposit) has been added — see [docs/29-slice-20-wallet-balance-enforcement-and-deposit.md](docs/29-slice-20-wallet-balance-enforcement-and-deposit.md).

- New `POST /api/wallets/me/deposit` (mock instant credit) — the funding path that made balance enforcement possible.
- `cycles.service.ts#pay()` now blocks on insufficient balance with a clear shortfall message; the system recovery debit path now also checks balance and records `FAILED` recovery attempts instead of always succeeding.
- **Important runtime note**: paying a contribution from the web or mobile UI will now fail with an insufficient-funds error unless the member has been funded via the deposit endpoint directly (no deposit UI exists yet). This was flagged to the user before shipping and confirmed — ship enforcement now, build the deposit UI in a later UI pass.
- Checks passed: full workspace typecheck, API tests, API build.
- Live-verified: `scripts/smoke-wallet-balance-enforcement.sh` — payment blocked at 0 balance with exact shortfall shown, deposit of NGN 5,000 succeeds, payment then succeeds, final balance correctly 4,000.

Four backend-only slices (17, 18, 19, 20) shipped this pass without UI work, per the "lay foundations first" direction. **Action item for whoever picks up UI next**: contribution payments will appear broken in the web/mobile demo until either a deposit UI is built or test wallets are funded via `POST /api/wallets/me/deposit`.

Slice 21 (deposit UI) has been added — see [docs/30-slice-21-deposit-ui.md](docs/30-slice-21-deposit-ui.md).

- First UI slice after the backend-only run (17-20); directly fixes the Slice 20 regression where contribution payments started failing in the UI with no way to fund a wallet.
- Web: Wallet panel gained a deposit form + Recent transactions list. Mobile: OnboardingCard gained a deposit field + button.
- Live-verified in the browser: deposited NGN 5,000 as the seeded admin, balance updated immediately, success notice rendered, transaction appeared in Recent transactions — confirmed via screenshot.
- Mobile verified via typecheck + live Metro bundler check (no native device interaction testing available in this environment).
- Checks passed: full workspace typecheck, mobile typecheck, API tests, web production build.
- All three dev servers (api/web/mobile) restarted and confirmed genuinely listening via PowerShell (not just agent-sandbox curl) before verification.

Web/mobile contribution payments now work end-to-end again once a member deposits first. No withdrawal flow or admin-facing wallet view yet — reasonable follow-ups, not required to unblock Slice 20's regression.

Slice 22 (wallet transaction history + first design system pass) has been added — see [docs/31-slice-22-wallet-transaction-history-design-system.md](docs/31-slice-22-wallet-transaction-history-design-system.md).

- Reviewed `ASSIST_UI_UX_DOCUMENTATION.md` (color tokens, status states, tooltip rules) and the `sample1`-`sample5` Divest reference screenshots for design direction, then applied both to the wallet panel.
- Added the documented color tokens as CSS variables (`--color-primary`/`--color-success`/`--color-attention`/`--color-alert`/`--color-muted`/`--color-disabled-bg`) — first time they're used anywhere in the codebase.
- New reusable patterns: `.status-pill` (mint/orange/red per documented status mapping) and `.transaction-row` (icon circle + details + amount/pill), modeled on the Divest "Recent Transactions" list pattern from the samples. Written generically so they can extend to governance/cycle/audit views later, not hard-coded to wallet only.
- Web wallet panel redesigned with the new transaction-row pattern, a "See all" expand toggle, and a proper empty state.
- Mobile gained transaction history entirely (had none before) — `getWalletTransactions()` added and wired in, with RN StyleSheet equivalents of the same visual pattern.
- Live-verified in the browser: confirmed via computed styles that the `completed` status pill renders with the exact documented mint token.
- Checks passed: full workspace typecheck, mobile typecheck, web production build.

Design tokens and the status-pill/transaction-row pattern are now established in the codebase and ready to extend to governance proposal cards, cycle cards, and audit log rows in a future UI pass.

Slice 23 (status-pill rollout, cooperative UI, wallet history pagination) has been added — see [docs/32-slice-23-status-pills-cooperatives-ui-wallet-history.md](docs/32-slice-23-status-pills-cooperatives-ui-wallet-history.md). All three follow-ups from Slice 22, done in priority order in one pass.

1. **Status pills everywhere**: extended the pattern from the wallet panel to cycle state, payout status, governance proposal state, and group status, in both web (`statusPillClass()` helper) and mobile (`statusPillStyle`/`statusPillTextStyle` + a `pill` prop on `StatusRow`).
2. **Cooperative UI (web only)**: full create/list/detail/add-member flow added to the web admin dashboard, mirroring the existing Groups panel layout. Group creation gained a "Cooperative (optional)" selector. Mobile deliberately skipped — consistent with mobile staying lighter on admin-only operations (already excludes audit logs, template management, proposal creation).
3. **Wallet history filter + pagination**: type filter (All/Credits/Debits) and a "Load more" button replacing the old fixed-size "See all" toggle, since the web app has no routing for a separate history page.
- All three live-verified in the browser against the real API: created a cooperative end-to-end (including the negative "already a member" path), confirmed the transaction type filter switches correctly with filter-aware empty states.
- Checks passed: full workspace typecheck, API tests, web production build.
- **Process note**: running `next build` against the same `.next` directory as a live `next dev` process corrupted the dev server's hot-reload state twice this session (stale network log, clicks stopped registering) — fixed each time by stopping/restarting the `web` preview server. Treat a build-verification step during an active dev session as something that needs a dev-server restart afterward.

Slice 24 (wallet withdrawal flow) has been added — see [docs/33-slice-24-wallet-withdrawal.md](docs/33-slice-24-wallet-withdrawal.md).

- New `POST /api/wallets/me/withdraw`, mirroring `deposit()` with the same balance enforcement as contribution payments (exact-shortfall error, never lets balance go negative). New audit action `WALLET_WITHDRAWN`, migration `20260621024716_wallet_withdrawn_audit`.
- Web and mobile both gained a withdraw field/button next to deposit.
- Found and fixed a labeling bug during live verification: transaction rows only distinguished credit vs debit generically, so a withdrawal showed as "Contribution / Recovery". Added `describeTransaction()` (web + mobile) that infers the real subtype from `providerReference` prefix — now correctly shows Deposit/Withdrawal/Payout/Recovery debit/Contribution.
- Checks passed: full workspace typecheck, mobile typecheck, API tests.
- Live-verified: `scripts/smoke-wallet-withdrawal.sh` (blocked at 0 balance, deposit, in-balance withdrawal, over-balance withdrawal correctly blocked with exact shortfall, final balance/history correct) plus live browser confirmation of the balance update and the label fix.
- Skipped `next build` verification this slice (corrupted the dev server twice in the prior slice) — relied on typecheck + the dev server's own Fast Refresh + live browser checks instead.

Slice 25 (cooperative legal compliance, invitations, bulk onboarding, scoped audit) has been added — see [docs/34-slice-25-cooperative-legal-compliance-and-bulk-onboarding.md](docs/34-slice-25-cooperative-legal-compliance-and-bulk-onboarding.md).

- User-driven requirement, prompted by real Nigerian cooperative-society registration rules: cooperatives now require legal info at creation (legal name, state registration number, TIN, mock certificate reference) and start `PENDING_VERIFICATION` until a platform admin reviews and verifies/rejects them. This is a new `verificationStatus`, kept separate from the existing operational `CooperativeStatus`.
- Added a `CooperativeInvitation` flow (invite by email → invitee accepts/declines), distinct from the existing direct add-member action.
- Added bulk member onboarding: admin pastes a member list, existing accounts are added directly, brand-new accounts get created with a generated temporary password (returned in the response only, never logged — there's no real email/SMS delivery to communicate it any other way).
- Added per-cooperative scoped audit log (`GET /api/cooperatives/:id/audit-logs`), additive to the existing platform-wide admin audit view.
- Migration note: `prisma migrate dev` can't run in this non-interactive environment when it needs to confirm a new unique constraint — worked around by generating the SQL via `prisma migrate diff --script`, applying it directly via psql, then `prisma migrate resolve --applied` to keep the migration history consistent. Had to delete two leftover test cooperatives from earlier slices' live verification first, since the new legal-info columns are required with no default.
- Web: updated the existing create-cooperative form with the four new required fields (would have otherwise broken once they became mandatory), added verification-status pills, a bulk-add textarea with per-row results, and a "View cooperative audit log" button.
- Checks passed: full workspace typecheck, API tests.
- Live-verified: `scripts/smoke-cooperative-legal-compliance.sh` covering validation rejection, successful creation, duplicate registration number rejection, invite/accept, bulk-add (new account vs. already-member), role-guard rejection, platform-admin verify + double-verify conflict, and the scoped audit log returning exactly the cooperative's own events. Browser: created a cooperative through the live form, viewed its audit log, submitted an intentionally malformed bulk-add row (confirmed nested DTO validation correctly rejected it), then a valid one (confirmed new member + temporary password + updated count all appeared).

Slice 26 (cooperative invitation inbox, web) has been added — see [docs/35-slice-26-cooperative-invitation-inbox.md](docs/35-slice-26-cooperative-invitation-inbox.md).

- Closed the gap flagged at the end of Slice 25: the cooperative invitation backend existed but had no invitee-facing UI. Added `listMyCooperativeInvitations()` / `respondToCooperativeInvitation()` to the web API client and a "My cooperative invitations" panel (cooperative name, inviter's message, Accept/Decline) that appears whenever the signed-in user has a pending invitation.
- Pure UI consumption of existing Slice 25 endpoints — no backend changes.
- Checks passed: full workspace typecheck, API tests.
- Live-verified: created a real invitation via the API for the seeded admin user, reloaded the browser, confirmed the panel rendered with the correct cooperative name and message, clicked Accept, and confirmed the panel cleared and the success notice appeared.
- Mobile still has zero cooperative UI (create, detail, invitations, bulk-add) — likely next if continuing this thread.

Slice 27 (mobile cooperative UI) has been added — see [docs/36-slice-27-mobile-cooperative-ui.md](docs/36-slice-27-mobile-cooperative-ui.md).

- Closed the last flagged gap: mobile had zero cooperative UI. Added create/list/detail/invite/accept-decline, mirroring the web Slice 25/26 functionality and the existing `GroupsCard` component pattern. New `CooperativesCard` component, wired into `loadDashboard()` alongside groups/wallet/notifications.
- Deliberately kept bulk member upload and the per-cooperative audit log viewer web-only — those are admin/ops tooling, consistent with this codebase's existing web-is-admin / mobile-is-member-facing split.
- Checks passed: mobile typecheck, full workspace typecheck, API tests.
- Verified via clean typecheck plus a successful native Expo bundle (681 modules, iOS and Android, no errors) from the live Metro bundler logs. No live device interaction performed this session (no device-screenshot tooling active).

Slice 28 (reports, compliance, and escalation handling) has been added — see [docs/37-slice-28-reports-compliance-escalation.md](docs/37-slice-28-reports-compliance-escalation.md). Android Expo Go connectivity issue confirmed resolved by the user.

- Closed the last remaining open item: no way to report fraud/disputes/harassment/misconduct, and no admin triage workflow. New `Report` model + `ReportCategory`/`ReportStatus` enums, file → assign → resolve/dismiss flow, additive migration (no destructive cleanup needed this time, unlike Slice 25).
- `POST /api/reports`, `GET /api/reports/mine` for any user; `GET/POST /api/admin/reports*` for platform admins only.
- Web: new "Reports & compliance" panel (file + my reports) for everyone, and a platform-admin-gated "Reports queue" panel with status filter, assign, resolve, dismiss.
- Checks passed: full workspace typecheck, API tests.
- Live-verified: `scripts/smoke-reports.sh` covering validation, filing, role-guard rejection, assign + double-assign conflict, resolve + double-resolve conflict, and notification delivery. Browser: filed a report, saw it in both the filer's and admin's views, assigned it to self, filtered by status, resolved it with notes.
- **Found and fixed a real staleness bug during live verification**: resolving a report only refreshed the admin queue, leaving the reporter's own "My reports" view stuck at `OPEN` until a full reload. Fixed by refreshing both lists in parallel in `onResolveReport`, then re-verified end to end with a second report — confirmed the fix.

Slice 29 (mobile report filing) has been added — see [docs/38-slice-29-mobile-report-filing.md](docs/38-slice-29-mobile-report-filing.md).

- Closed the scope note from Slice 28: mobile can now file reports (category chips + description + my-reports list with resolution notes), mirroring the web panel minus the admin queue.
- **Caught a real bug `tsc` couldn't catch**: importing `reportCategories` as a *value* (not just a type) from `@assist/shared` typechecked cleanly but failed at the Metro bundler level (`Unable to resolve module @assist/shared`) — this mobile app had only ever used type-only imports from the shared package before, which TypeScript erases pre-bundle, so this was the first time a value import's actual bundling was exercised. Fixed by defining the category array as a local const instead. Verified the fix by directly curling the compiled Metro bundle (not just relying on tsc) and confirming HTTP 200 with zero resolution errors.
- Checks passed: mobile typecheck, full workspace typecheck, API tests, plus the direct bundle-fetch verification described above.

Slice 30 (cooperative financial summary and platform-wide oversight) has been added — see [docs/39-slice-30-cooperative-financial-summary-oversight.md](docs/39-slice-30-cooperative-financial-summary-oversight.md). User picked "cooperative management depth" from docs/21-roadmap-future-use-cases.md when asked which roadmap item "start next slice" referred to.

- Pure aggregation, no schema changes: `CooperativesService#computeFinancialSummary()` rolls up group counts, active cycles, total collected, and total paid out across a cooperative's groups.
- Cooperative detail (`GET /api/cooperatives/:id`) now includes this `summary`. New `GET /api/admin/cooperatives` (platform-admin only) lists every cooperative with its summary in one place — distinct from the existing pending-verification compliance queue.
- Web: financial summary block in the cooperative detail panel, new platform-admin-only "Cooperative oversight" panel.
- Checks passed: full workspace typecheck, API tests.
- Live-verified: confirmed zeroed summaries for cooperatives with no groups, then created a real cooperative + group and confirmed `totalGroups` correctly ticked to 1 (with `activeGroups: 0` since not yet started). Browser: confirmed the oversight panel lists all cooperatives correctly and the detail panel's financial summary renders correctly once a cooperative is selected.

Slice 31 (per-cooperative governance and multi-admin role management) has been added — see [docs/40-slice-31-cooperative-governance-multi-admin.md](docs/40-slice-31-cooperative-governance-multi-admin.md).

- Promotion to admin is direct/unilateral (purely additive, no risk). Demotion and member removal go through a vote among current admins only (quorum = majority of admins), mirroring the Group-level GovernanceProposal/GovernanceVote pattern but scoped to admins rather than the full membership.
- Sole-admin protection: can't even propose demoting/removing the only remaining admin.
- New `CooperativeProposal`/`CooperativeProposalVote` models, additive migration. New `CooperativeGovernanceService` kept separate from the already-large `CooperativesService`.
- Web: per-member promote/propose-demotion/propose-removal actions with inline reason field, plus a governance proposals panel with vote tallies and Approve/Reject buttons.
- Checks passed: full workspace typecheck, API tests.
- Live-verified: `scripts/smoke-cooperative-governance.sh` (blocked demoting a non-admin, promotion + double-promotion conflict, non-admin forbidden from proposing/voting, a real 2-admin vote correctly resolving to REJECTED when the target voted against their own demotion). Browser: promoted a member to admin live, proposed a demotion with a reason, cast a vote, and confirmed the tally and OPEN state updated correctly without reaching quorum on a single vote.

Slice 32 (cooperative governance audit fix and mobile parity) has been added — see [docs/41-slice-32-governance-audit-fix-and-mobile-parity.md](docs/41-slice-32-governance-audit-fix-and-mobile-parity.md).

- **Found and fixed a real gap**: the per-cooperative scoped audit log (Slice 25) never included `targetType: "CooperativeProposal"` in its filter, so Slice 31's governance proposal/vote audit events were being recorded correctly but were invisible through the scoped admin view. Confirmed against real data (a cooperative with an actual demotion proposal/vote) before and after the fix.
- Mobile gained full governance parity with web: promote/demote/remove member actions, a reason field, and a proposals list with vote tallies and Approve/Reject buttons in `CooperativesCard`.
- Checks passed: full workspace typecheck, API tests, re-ran the governance smoke test against the restarted API to confirm no regression, and verified the mobile Metro bundle compiles cleanly (HTTP 200, zero resolution errors, new code confirmed present in the compiled output) — applying the bundling-vs-typechecking lesson from Slice 29.

Slice 33 (peer-to-peer financial agreements, web) has been added — see [docs/42-slice-33-peer-to-peer-financial-agreements.md](docs/42-slice-33-peer-to-peer-financial-agreements.md). User picked this over trade credit when asked which roadmap item to switch to.

- First slice of a new domain, separate from rotational groups/cooperatives: person A lends person B money. Assist NG never holds the money — disbursement and repayment are both ordinary wallet transfers via the existing `WalletsService#recordTransaction()`, the same ledger writer every other financial flow uses.
- MVP scope: lump-sum principal + interest, one due date, not an installment plan.
- New `P2PAgreement`/`P2PRepayment` models, additive migration, new `P2PAgreementsModule`. Propose/respond/cancel/repay/evaluate endpoints, balance checks at the right moments (lender's balance on accept, borrower's on repay), manual default evaluation mirroring `CyclesService`'s evaluate() pattern.
- Web: new "Peer-to-peer loans" panel — propose form + my-agreements list with role-appropriate actions (Accept/Decline, Cancel, Repay, Evaluate).
- Checks passed: full workspace typecheck, API tests.
- Live-verified: `scripts/smoke-p2p-agreements.sh` covering the full lifecycle including pre-funding rejection, exact-balance disbursement, repay-too-much rejection, partial+final repayment completing the agreement at exactly zero outstanding, post-completion repay conflict, and a forced-overdue default. Browser: proposed a real loan through the live form, accepted it as the other party via API, and confirmed the lender's view updated to ACTIVE live.
- Mid-session note: all three preview servers (api/web/mobile) got reset partway through this slice — restarted and re-verified everything from scratch with no issues.
- Scope notes for next time: no mobile UI yet, no ATS score integration on default/completion (the actual "trust infrastructure" payoff), and "authorized recovery" stays manual (file a Report) since there's no automated leverage for P2P defaults the way rotational groups have via payout timing.

Slice 34 (P2P Assist Trust Score integration and mobile UI) has been added — see [docs/43-slice-34-p2p-ats-integration-and-mobile-ui.md](docs/43-slice-34-p2p-ats-integration-and-mobile-ui.md).

- Closed both scope notes from Slice 33. Completing a P2P loan now records `ON_TIME_PAYMENT` (+5 on time, +2 late) on the borrower's Assist Score; defaulting records `DEFAULT` (-20). No schema change needed — `AssistScoreEvent.groupId`/`cycleId` were already nullable for exactly this kind of non-group signal. Web's ATS panel renders these automatically since it displays events generically.
- **Found a real bug while verifying this, didn't paper over it**: logged into the web dashboard as a genuine non-admin individual user (the P2P borrower test account) to check their Trust Score panel, and the entire dashboard came back empty — no error visible anywhere. Root cause: `admin-login.tsx`'s initial load calls `getAdminOverview()` (PLATFORM_ADMIN/COOPERATIVE_ADMIN-gated) as the first item in one giant `Promise.all`; a 403 there silently aborts every other `set...()` call, and the resulting error lands in state that only renders on the pre-login screen, already passed by then. Did NOT patch this — most of the *other* calls in that same `Promise.all` (audit logs, notification template management) are also admin-gated, so a partial fix wouldn't actually let non-admins use this dashboard; this app is `AdminLogin` by design, and per the established web-is-admin/mobile-is-member-facing convention, ordinary users were never meant to log in here. Documented as a known architectural limitation rather than rushing a wrong-altitude fix.
- The actual fix: added P2P agreement UI to mobile (new `P2PLoansCard`), where ordinary individual users already successfully operate today.
- Checks passed: full workspace typecheck, API tests, ATS integration verified directly against real event data (exactly the expected +5/-20 net to -15 reliability), mobile bundle verified via direct Metro curl (HTTP 200, zero resolution errors), and the full P2P smoke test re-run clean against the final state.

Slice 35 (platform admin P2P loans oversight) has been added — see [docs/44-slice-35-p2p-admin-oversight.md](docs/44-slice-35-p2p-admin-oversight.md).

- Mirrors Slice 30's cooperative oversight: platform admins now see every P2P agreement plus an aggregate exposure summary (active outstanding, defaulted outstanding) computed from `totalRepayable - repaidTotal`, not just agreement counts.
- New `GET /api/admin/p2p-agreements?status=`, `P2PAgreementsService#listAllForOversight()`. Web: new oversight panel with a status filter.
- Checks passed: full workspace typecheck, API tests. Live-verified: role-guard rejection, correct aggregate summary against real accumulated test data, status filtering both via API and live in the browser.
- Hit the same Fast-Refresh thrashing instability as Slice 23 mid-verification (login submissions silently swallowed while the page kept rebuilding) — fixed the same way, a clean web server restart.

Slice 36 (P2P loan due-date reminders) has been added — see [docs/45-slice-36-p2p-due-reminders.md](docs/45-slice-36-p2p-due-reminders.md). User asked for "trade credit, deeper P2P (installment schedules, due-date reminders)" — sequencing as: reminders (this slice, smallest), trade credit (next), installment schedules (deferred, biggest schema change).

- `P2PAgreement.reminderSentAt` (single additive column) makes the reminder job idempotent. New admin-triggered `POST /api/admin/p2p-agreements/send-due-reminders` notifies both parties of any ACTIVE agreement due within 48h that hasn't been reminded yet.
- Web: "Send due reminders" button added to the existing P2P oversight panel.
- Checks passed: full workspace typecheck, API tests. Live-verified: created a real agreement due within 24h, triggered reminders (sent 1), re-ran immediately (sent 0, confirming idempotency), confirmed the borrower's actual notification feed has the right message. Clicked the button live in the browser too.
- Hit the same Fast-Refresh thrashing instability as Slices 23/35 again mid-verification — same fix (clean web restart), now a well-established quick resolution for this recurring dev-server issue.
- Installment schedules explicitly deferred — needs a real schema change (new P2PInstallment model), bigger scope than fit alongside trade credit and this slice.

Slice 37 (trade credit, web) has been added — see [docs/46-slice-37-trade-credit.md](docs/46-slice-37-trade-credit.md). Third roadmap use case, completing the "trade credit, deeper P2P" request alongside Slice 36.

- Reuses almost the entire P2PAgreementsService shape, with one deliberate structural difference: accepting a trade credit agreement never moves wallet funds (goods change hands off-platform; only the resulting repayment is a real wallet transfer). The buyer-lookup endpoint (`GET /api/trade-credit/buyer-lookup`) is the feature's actual point — lets a supplier check a buyer's Assist Score/confidence/verification level instead of informal reputation before proposing.
- Learned from Slice 34's lesson: shipped reminderSentAt + ATS integration in this same slice from day one, rather than as separate follow-ups like P2P needed.
- New TradeCreditAgreement/TradeCreditRepayment models, additive migration, new TradeCreditModule. Admin oversight + due-reminders endpoints mirror P2P's exactly.
- Web: new "Trade credit" panel (buyer lookup, propose form, my-agreements with role actions) and "Trade credit oversight" admin panel.
- Checks passed: full workspace typecheck, API tests. Live-verified: confirmed zero wallet movement at proposal/acceptance (the core structural difference from P2P), insufficient-balance rejection, full repayment moving exactly the credit amount, ATS scoring on both completion and default, admin oversight aggregation. Browser: buyer lookup live showing a real buyer's actual trust profile, both panels rendering real smoke-test data correctly.
- Hit the same web Fast-Refresh thrashing instability multiple times (now a well-worn, quick fix: clean server restart).
- Scope notes: no mobile UI yet (following P2P's web-first sequencing); installment schedules remain deferred for both P2P and trade credit.

Slice 38 (P2P borrower WhatsApp invite) has been added — see [docs/47-slice-38-p2p-whatsapp-invite.md](docs/47-slice-38-p2p-whatsapp-invite.md). User request: lender submits borrower's phone number when setting up the agreement; if marked as WhatsApp-reachable, the platform sends a specific invite message template.

- `P2PAgreement` gained `borrowerPhone`/`borrowerWhatsappOptIn`/`whatsappInviteSentAt`. Added `WHATSAPP` to `NotificationChannel`, but deliberately kept it OUT of the generic per-user-preference delivery pipeline — this is a one-off invite triggered by the lender's action, not a routine subscribed notification. New `NotificationsService#sendWhatsAppMessage()` creates the message and marks it SENT immediately (mocked, like every other delivery channel here).
- Message body matches the user's exact requested template, with the lender's real name, borrower's first name, and loan amount substituted in.
- Web + mobile propose forms both gained a phone field + WhatsApp opt-in control; both show "WhatsApp invite sent" once one has gone out.
- Checks passed: full workspace typecheck, API tests, mobile bundle verified via Metro curl. Live-verified: `scripts/smoke-p2p-whatsapp-invite.sh` (exact message content, correct delivery record, no duplicate send when opt-in omitted) plus a full live browser walkthrough — registered a fresh borrower, proposed through the live form with phone+checkbox filled in, confirmed the success notice, the inline status, and the borrower's actual notification body all matched exactly.
- Scope note: P2P-only for now; trade credit doesn't have this yet but could reuse the same pattern if wanted.

Slice 39 (trade credit WhatsApp invite + Assist Trust Score rescale to 0-100) has been added — see [docs/48-slice-39-trade-credit-whatsapp-and-score-rescale.md](docs/48-slice-39-trade-credit-whatsapp-and-score-rescale.md).

- Extended Slice 38's P2P WhatsApp invite to trade credit (buyerPhone/buyerWhatsappOptIn/whatsappInviteSentAt on TradeCreditAgreement, same message template with "trade credit agreement"/"supplier" instead of "loan agreement"/"lender"). Web form updated to match; mobile trade credit UI still doesn't exist at all (deferred since Slice 37), so nothing to add there yet.
- Rescaled the Assist Trust Score from 300-900 to 0-100: base 50 (was 500), identity trust 0/10/15/20 (was 0/80/140/200), contribution reliability -25..+35 (was -200..+350), community trust -10..+15 (was -100..+150), overall clamp [0,100] (was [300,900]). No other code had the old scale hardcoded (checked web/mobile UI) so this was a contained single-service change. AssistScore.score column default also moved 500->50, though recalculate() always overwrites on read so no backfill was needed.
- Checks passed: full workspace typecheck, API tests. Live-verified: smoke script confirming exact WhatsApp message content, no duplicate sends, and a fresh user's score landing at exactly 50; checked the admin account (heavy accumulated history from this session) recalculates to 64, well within the new bound. Browser: Trust Score panel showed 64 live, proposed a real trade credit agreement through the live form with phone+checkbox, confirmed notice/inline-tag/actual message all correct.

Slice 40 (Google Stitch design system discovery and adoption) has been added — see [docs/49-slice-40-stitch-design-system-adoption.md](docs/49-slice-40-stitch-design-system-adoption.md).

- Connected a Google Stitch MCP server and found an existing project literally named "Assist Financial Trust Infrastructure" — 67 screens plus a "Secure Infrastructure" design system, clearly pre-existing design work for this exact product. The project's vision document matches our own docs/00-vision-and-mission.md almost exactly (no scope surprises); many screens map directly onto features built this session (ATS 100-pt scale, trade agreements, dispute center, recovery flows, cooperative dashboard, KYC).
- Adopted the design system's token set into apps/web/app/styles.css: Deep Forest Green primary, Slate Blue secondary, Gold tertiary, full surface-container scale, Trust Tier color system. Old hardcoded hex values replaced via targeted find-and-replace with legacy --color-* aliases kept pointing at the new tokens, so no component code needed to change.
- Checks passed: full workspace typecheck (CSS-only change). Live-verified via preview_eval computed-style inspection (full-page screenshots kept timing out due to the dashboard's accumulated test data size) — confirmed --primary, status-pill colors, button colors, and focus ring all resolve to the exact new token values; confirmed the Trust Score panel still renders correctly alongside the new theme.
- Scope notes: mobile not touched yet (still old palette); a few Stitch screens describe unbuilt features (Customer Trust Search, Security Dashboard, Scan Physical Receipt, Invoice Follow-up Automation) — flagged, not assumed into backlog.

Slice 41 (mobile Trust Profile rebuild from Stitch layout) has been added — see [docs/50-slice-41-mobile-trust-profile-stitch-rebuild.md](docs/50-slice-41-mobile-trust-profile-stitch-rebuild.md).

- First UI build following Stitch's actual screen structure (not just tokens). All 67 Stitch screens are mobile-width, confirming this design targets mobile, consistent with the established web-is-admin/mobile-is-member-facing split.
- Asked the user how far to take this (full tab-nav rebuild vs content-only vs web instead) — chose content/structure-only within the existing single-scroll mobile architecture, no new dependencies (no nav library, no SVG for the literal circular gauge — used a plain circular badge instead).
- Pulled the real HTML for the "ATS Trust Profile (100-pt Scale)" screen via direct curl (WebFetch summarizes through a model and loses the actual markup — learned this the hard way mid-task). Rebuilt mobile's ScoreCard into 5 sections matching that screen's structure: hero score callout, ATS breakdown bento with real component values, privacy assurance card (using a true fact about this codebase, not invented copy), and a verification-tier grid driven by real verificationLevel data.
- Added a `theme` token object to mobile matching the same "Secure Infrastructure" values adopted into web in Slice 40 — used for this component only; rest of mobile's literal colors remain a follow-up.
- Checks passed: mobile typecheck, full workspace typecheck, API tests (no backend changes). Verified via direct Metro bundle curl (HTTP 200, zero resolution errors, new component code confirmed present) rather than trusting tsc alone.
- Scope note: only the Trust Profile screen's structure was rebuilt this slice; the other ~65 Stitch screens with already-built equivalents (Dashboard, Cooperative Dashboard, Dispute Center, Recovery flows, etc.) remain on the older layout — each is its own bounded follow-up.

Slice 42 (web Trust Profile desktop reflow + Stitch generation attempt) has been added — see [docs/51-slice-42-web-trust-profile-and-stitch-generation-attempt.md](docs/51-slice-42-web-trust-profile-and-stitch-generation-attempt.md).

- User asked to request a real desktop screen generation from Stitch rather than hand-build web layouts. Tried twice (generate_variants with deviceType DESKTOP, then generate_screen_from_text with an explicit design system attached) — both timed out, confirmed via get_project that the screen count never increased (genuine failures, not slow successes). Switched to hand-building after two real failures rather than retrying a third time.
- Built the desktop-reflowed version of Slice 41's Trust Profile structure directly in apps/web/app/styles.css: 2-column hero row, 4-column verification grid, collapsing to single-column under 900px via media query (same markup, no separate mobile/desktop JSX needed).
- Checks passed: full workspace typecheck, API tests. Live-verified: confirmed real-data rendering (tier, score, breakdown, verification grid), hit the same recurring Fast-Refresh thrashing issue (same fix: clean restart), and caught the responsive grid correctly collapsing at the preview's default narrow viewport — used preview_resize to 1280x900 to confirm the actual desktop multi-column layout, then visually via screenshot.
- Scope note: Stitch's generation tools may still work for other screens/prompts; this slice's two failures are documented as a known risk to budget for, not a verdict that they never work.

Slice 43 (web routing + real signup + PayPal-style page restructure) has been added — see [docs/52-slice-43-web-routing-and-paypal-restructure.md](docs/52-slice-43-web-routing-and-paypal-restructure.md).

- User flagged pace was too slow to meet timeline, asked to focus on UI, model after PayPal's minimalist design (clean white cards, bold balance numbers, pill buttons, generous spacing), and fix each section into its own page.
- Reality before this slice: single 5,259-line admin-login.tsx at `/`, no real routing, signup disabled. Pivoted to real Next.js App Router: SessionProvider context (localStorage-persisted), AppShell with sidebar nav, AuthShell for /signin and /signup, and 9 separate feature pages (dashboard, wallet, trust, groups, cooperatives, agreements, trade-credit, reports, admin). Added registerAccount/verifyEmail/verifyPhone client functions and a real multi-step signup flow.
- Added PayPal-style CSS primitives (.pp-card, .pp-card-hero, .pp-balance, .pp-pill-button, .pp-grid, .pp-list, .pp-empty) using the existing Slice 40 design tokens — no new colors, just new component primitives.
- Old admin-login.tsx left in place as dead code (no longer referenced by `/`) to keep this slice purely additive; will delete in a follow-up after new pages are exercised in real use.
- Checks passed: full workspace typecheck. All new routes (/signin, /signup, /dashboard) return HTTP 200 from the live dev server. Login API confirmed still working against the admin account.
- Mobile (5,000-line App.tsx monolith) deliberately NOT touched in this slice — combining web + mobile restructure would have been too big to land safely. Mobile gets the same treatment in the next slice (React Navigation + per-screen split + PayPal aesthetic).

Slice 44 (mobile navigation shell extraction) has been started — see [docs/53-slice-44-mobile-navigation-shell.md](docs/53-slice-44-mobile-navigation-shell.md).

- Started the mobile restructure that was explicitly deferred after Slice 43.
- Added `apps/mobile/src/navigation.tsx` with `MobileTabBar`, `MobileOverflowMenu`, navigation types, and shared badge styling.
- Added `apps/mobile/src/theme.ts` and `apps/mobile/src/screens/utility-screens.tsx`.
- Added `apps/mobile/src/screens/wallet-screen.tsx` and switched the Wallet tab to the extracted component.
- Rewired `apps/mobile/App.tsx` to use the extracted shell components while preserving current role-based navigation behavior.
- Rewired Settings and Support to render from extracted screen components.
- Applied the supplied Create Trade Agreement structure to the trade-credit flow while preserving Assist NG brand assets/tokens: web `/trade-credit` now has a business create-agreement workspace with buyer lookup, terms, trust/risk cards, and consent footer; mobile trade credit now starts with a branded New Trade Agreement card.
- Continued from the agreement-success and invoice-review screenshots: added web executed-agreement confirmation, web digital invoice review panel, and matching mobile agreement-generated/invoice-review cards.
- Checks passed again after the success/invoice additions: mobile typecheck and full root workspace typecheck.
- Kept the screen branches in `App.tsx` for now; the next step is extracting screens one at a time, beginning with Home/dashboard and Wallet.
- Checks passed: mobile typecheck from `apps/mobile`, full root workspace typecheck.
- Metro root is responding on port `8081`; full Android bundle fetch timed out in the tool window, so Expo Go reload remains the final visual verification step.

Next slice: continue mobile screen extraction and PayPal-style mobile layout cleanup, starting with Home/dashboard and Wallet.

## Latest Slice Notes

- Mobile admin workspace has been added.
- Admin fee disabled states now say `No Admin Fee` instead of `Off`.
- Mobile now shows an `Admin workspace` card for admin roles.
- Group admins can start an eligible selected group from mobile.
- Full platform/cooperative admin operations remain web-first for now.
- Added docs page: `docs/19-slice-11-mobile-admin-workspace.md`, linked from `README.md`.
- Checks passed after mobile-admin work: mobile typecheck, web typecheck/build, API typecheck/tests.

- Group admin fee rules were corrected to once per round.
- Group creation now supports `adminFeeEnabled`, `adminFeeAmount`, and `adminFeeMode`.
- `TOP_UP` collects each member's admin fee once at the start of the round.
- `DEDUCT_FROM_PAYOUT` deducts only the recipient's own admin fee from their turn amount.
- Contribution cycles now store whether admin fee applies, fee amount, total fee, and fee mode.
- Cycle 1 and rollover cycles now use round-aware fee totals.
- Admin web now lets admins toggle admin fees on/off, set the fee amount, and choose the fee mode.
- Mobile group and cycle cards now show whether the admin fee is off, added once at round start, or deducted once from the recipient turn.
- Platform fee remains the existing 1% contribution-total calculation because the platform-fee requirement sentence was incomplete.
- Added docs page: `docs/18-slice-10-group-admin-fees.md`, linked from `README.md`.
- Checks passed after admin-fee work: Prisma migrate, shared typecheck, API typecheck/build/tests, web typecheck/build, and mobile typecheck.

- Product naming has been updated: user-facing software name is `Assist NG`, and `ASSIST Trust Score` now appears as `Trust Score`.
- Completed group summary visibility has been added.
- `GET /api/groups/:groupId` now returns `cycleSummary` with total cycles, paid cycles, active cycle status, total collected, total paid out, last payout completion time, and next action.
- Admin web and mobile group detail panels now show cycle summary figures and completed-group next action.
- Added docs page: `docs/17-slice-9-completed-group-summary.md`, linked from `README.md`.
- Checks passed after summary/naming work: shared typecheck, API typecheck/build/tests, web typecheck/build, and mobile typecheck.

- Contribution cycle rollover has been added.
- Processing a payout now creates the next `COLLECTING` cycle when another active member is still waiting for payout.
- Rollover uses active member join order for the next recipient and group frequency for the next due date.
- After the last active member payout, the group is marked `COMPLETED` and no next cycle is created.
- New audit action added: `CYCLE_ROLLED_OVER`.
- Shared payout response now includes `nextCycle` and `nextStep`.
- Admin web payout notice now reports whether the next cycle opened or the group completed.
- Mobile current-cycle selection now prefers live cycle states over old `PAID` cycles.
- Added docs page: `docs/16-slice-8-cycle-rollover.md`, linked from `README.md`.
- Checks passed after rollover work: Prisma generate/migrate, shared typecheck, API typecheck/build, web typecheck/build, and mobile typecheck.
- Updated API was restarted on `3007`; web remains on `3001`; Expo/Metro remains on `8081`.

Runtime notes:

- Port `3003` may still be held by a stale protected Node process on this Windows session.
- Port `3004` may also be held by a stale API process from this Windows session.
- Port `3005` may also be held by a stale protected API process from this Windows session.
- Port `3006` may also be held by a stale protected API process from this Windows session.
- Current local API port is `3007`; latest refreshed listener was verified after the member-score step.
- Current web dev port is `3001`.
- Current mobile Metro port is `8081`.
- The fresh Slice 3 API was validated on port `3005`.
- The fresh Slice 4 API was validated on port `3006`.
- If `3003` still serves old routes, close old Node terminals or reboot, then restart API.
- Run web on port `3001`.

Remaining next steps:

- Restart API and web terminals on current ports: API `3007`, web `3001`.
- Add contribution cycle web dashboard after the contribution backend foundation.

## Repo Map

```text
apps/
  api/      NestJS backend
  web/      Next.js admin app
  mobile/   Expo member app
packages/
  shared/   Shared enums, API envelope, constants
  ui/       Shared design tokens
  config/   Shared config helpers
docs/       Product, architecture, API, schema, execution docs
```

## Guardrails

- Do not store NIN or BVN.
- Raw bank statements must never be stored.
- Consent records must be stored permanently.
- Admins cannot force payouts or force debit members.
- Recovery debit is system-only and only applies after prior payout plus consent.
- Audit logs must be immutable.
