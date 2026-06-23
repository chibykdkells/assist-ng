# Assist NG Master Product Specification

## Product Positioning

Assist NG is a financial trust, contribution, and cooperative infrastructure platform.

Assist NG is not:

- A bank
- A lender
- A savings institution

Assist NG provides:

- Rotational contribution group management
- Cooperative management
- Financial reputation through Trust Score
- Partner financial product connectivity

## Core Platforms

Web app:

- Platform admin dashboard
- Cooperative admin dashboard
- Group admin dashboard
- Reports
- Compliance review
- Escalation handling

Mobile app:

- Individual user registration
- Wallet and verification
- Group discovery and joining
- Contributions
- Payment status
- ATS score card
- Notifications

## Verification Levels

### Level 0: Registered

Requirements:

- Email verification
- Phone verification

Can:

- Create account
- Browse groups

Cannot:

- Participate financially

### Level 1: Identity Verified

Requirements:

- NIN
- BVN
- Selfie
- Wallet creation

Can:

- Join groups
- Contribute
- Receive payouts

### Level 2: Financial Profile Verified

Requirements:

- Mono account connection
- Bank ownership verification
- Consent to statement analysis

Analyzed metrics:

- Salary detection
- Income consistency
- Account activity
- Credit inflow trends
- Account age

Stored:

- Derived metrics only

Not stored:

- Raw bank statements

### Level 3: Trust Verified

Built through:

- ATS performance
- Completed cycles
- Contribution reliability
- Cooperative participation
- Voting participation

## Wallet Creation

Required fields:

- First name
- Last name
- Phone number
- Date of birth
- State
- LGA
- City or town
- Address
- NIN
- BVN
- Selfie

Wallet infrastructure:

- Fintava
- Loma infrastructure

Sensitive data policy:

- BVN is session-only and never stored
- NIN is session-only and never stored
- Sensitive values are auto-cleared after submission, app close, or 10 minutes inactivity

## Group Trust Tiers

Trust tier is selected by the group admin during group creation and locked once the group starts.

### Tier 1: Standard

Requirements:

- Level 1 verification

Features:

- Standard participation

Fee cap:

- Up to 1.5 percent

### Tier 2: Enhanced

Requirements:

- Level 2 verification

Features:

- Financial profile analysis
- Higher ATS confidence

Fee cap:

- Up to 2.5 percent

### Tier 3: Premium Trust

Requirements:

- Level 2 verification
- Mono debit mandate consent

Features:

- Enhanced risk protection
- Recovery debit eligibility

Fee cap:

- Up to 3 percent

## Group Join Requirements

Before joining a group, a user must view:

- Group trust tier
- Verification requirements
- Recovery rules
- Fee structure

The user must provide consent before joining. The join button remains disabled until all requirements are completed.

Stored consent data:

- Consent timestamp
- Terms version
- Mono connection reference
- Debit mandate reference

## Contribution Groups

Supported:

- Rotational contribution groups

Not supported in MVP:

- Savings groups
- Contribution-only groups

Group admin configures:

- Group name
- Contribution amount
- Frequency
- Member cap
- Visibility
- Collection method
- Trust tier
- Enforcement mode

Supported frequencies:

- Daily
- Weekly
- Monthly

Supported payout methods:

- Fixed order
- Random draw
- Admin assigned
- Voting based

## Notifications

Member notifications:

- Contribution due
- Payment success
- Payment failed
- Grace started
- Grace ending
- Default recorded
- Cycle paused
- Cycle resumed
- Payout processing
- Payout completed
- Vote opened
- Vote completed

Admin notifications:

- Stuck payout
- Refund pending
- Manual review required

## Roles

Individual user:

- Register
- Verify account
- Create wallet
- Join eligible groups
- Contribute
- View wallet balance
- View ATS score
- Receive notifications

Group admin:

- Create group
- Invite members
- Start group
- Create proposals
- Trigger exceptional exit proposal
- View statuses

Group admin cannot:

- Force payout
- Force debit
- Override ATS
- Change group settings after start

Platform admin:

- Configure fees
- Configure trust tiers
- Configure enforcement modes
- Manage escalations
- View audit logs

## Locked Decisions

- Trust tier is selected by group admin
- Trust tier is locked after group start
- Mono verification is supported
- Mono statement analysis is supported
- Raw statements are never stored
- Consent is required before joining
- Mono debit mandate is required for Premium Trust groups
- Recovery debit is only for members who already received payout
- Recovery debit is triggered by the system only
- Admins cannot manually debit members
- Verification requirements are visible before joining
- Consent records are permanently stored
- ATS includes financial stability metrics
- ATS displays score and confidence
