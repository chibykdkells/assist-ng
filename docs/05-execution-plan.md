# Execution Plan

## Build Strategy

Build backend, web, and mobile side by side in thin slices. Do not build the full backend first and then start the apps. Every slice should produce usable backend APIs plus visible web and mobile screens where relevant.

## Workstreams

### Workstream 1: Backend

Owns:

- Database schema
- Authentication
- Authorization
- Wallet integration
- Verification integration
- Group APIs
- Contribution engine
- Payout engine
- ATS engine
- Notifications
- Audit logging

### Workstream 2: Web App

Owns:

- Platform admin dashboard
- Cooperative admin dashboard
- Group admin dashboard
- Group creation
- Member and cycle tracking
- Reports
- Compliance review
- Escalation views

### Workstream 3: Mobile App

Owns:

- Registration
- Verification
- Wallet view
- Group browsing
- Join consent flow
- Contribution status
- ATS score card
- Notifications

## Slices

### Slice 1: Registration

Backend:

- User model
- Auth endpoints
- Email and phone verification
- RBAC foundation

Web:

- Login
- Admin shell

Mobile:

- Register
- Login
- Verify email/phone

Done when:

- A user can register and reach Level 0
- Admin can log in to web shell

### Slice 2: Wallet And Identity Verification

Backend:

- Wallet model
- Identity verification endpoint
- Session-only NIN and BVN handling
- Wallet provider mock

Web:

- User verification status view
- Wallet status view

Mobile:

- Wallet creation form
- Identity verification flow
- Wallet balance screen

Done when:

- A user can create a wallet and reach Level 1
- NIN and BVN are not persisted

### Slice 3: Groups

Backend:

- Group model
- Group member model
- Group creation API
- Join requirements API
- Join consent API

Web:

- Group creation
- Group detail
- Start group action

Mobile:

- Browse groups
- View requirements
- Provide consent
- Join group

Done when:

- Group admin can create and start a group
- Member can join only when requirements are satisfied

### Slice 4: Contributions And Payouts

Backend:

- Contribution cycle model
- Payment model
- Wallet debit mock
- Cycle state transitions
- Payout processing
- Idempotency

Web:

- Cycle tracking
- Member payment status
- Payout status

Mobile:

- Contribution due
- Payment status
- Payout status

Done when:

- A complete cycle can move from collecting to paid
- Payout is blocked until full collection

### Slice 5: ATS

Backend:

- ATS component model
- ATS event model
- Score calculation
- Confidence labels

Web:

- Admin score view
- Member risk and trust view

Mobile:

- ATS score card
- Component breakdown

Done when:

- On-time, grace, default, and recovery events update score
- Score and confidence display consistently on web and mobile

### Slice 6: Enforcement, Recovery, Governance, Notifications

Backend:

- Enforcement rules
- Recovery attempts
- Governance proposals
- Voting
- Notifications
- Audit logs

Web:

- Proposal management
- Escalation dashboard
- Audit log view

Mobile:

- Vote screens
- Notifications
- Recovery notifications

Done when:

- Enforcement modes work
- System-only recovery is enforced
- Governance votes resolve correctly
- Audit logs record critical actions

## MVP Scope Control

Version 1 web:

- Admin dashboard
- Group creation
- Cooperative management
- Reports

Version 1 mobile:

- Register
- Wallet
- Join group
- View contributions
- View ATS score

Do not duplicate every capability on both platforms.

## Required Project Setup

- GitHub repository
- Monorepo scaffold
- Shared API types
- Shared validation rules
- Shared UI tokens
- Environment variable templates
- Testing seed data
- Mock wallet provider
- Mock SMS/email provider
- Staging database
- Deployment plan

