# Slice 1: Registration And Authentication

## Goal

Deliver the first usable vertical slice across API, web, and mobile.

## Scope

Backend:

- User model
- Registration endpoint
- Login endpoint
- Email verification endpoint
- Phone verification endpoint
- JWT access and refresh token flow
- Password hashing
- Role-based access control foundation

Web:

- Admin login screen
- Admin shell
- Empty dashboard state

Mobile:

- Register screen
- Login screen
- Email verification screen
- Phone OTP verification screen

Shared:

- Shared user roles
- Shared verification levels
- Shared API response envelope
- Shared validation rules

## Acceptance Criteria

- A user can register with email, phone, first name, last name, and password
- A new user starts at verification level `LEVEL_0`
- Email and phone verification can be completed independently
- Login returns access and refresh tokens
- Admin web shell is protected
- Mobile app shows the correct next verification step
- Passwords are never stored in plain text
- NIN and BVN are not part of Slice 1

## Current Implementation Notes

- API smoke passed for `POST /api/auth/register`, `POST /api/auth/verify-email`, and `POST /api/auth/verify-phone`.
- Registration returns `VERIFY_EMAIL_AND_PHONE`.
- Email verification returns `VERIFY_PHONE` until phone is verified.
- Phone verification returns `CREATE_WALLET` after both email and phone are verified.
- Mobile now includes sign-in, account creation, and email/phone verification modes before the member dashboard.
- Mock verification currently accepts any valid token/OTP length; provider-backed OTP delivery is a later production-hardening step.

## Suggested Implementation Order

1. Install dependencies
2. Create database and run first Prisma migration
3. Implement password hashing and user persistence
4. Implement registration
5. Implement login and token issuing
6. Implement email and phone verification mocks
7. Build web login
8. Build mobile register/login/verification screens
9. Add tests for registration and login
