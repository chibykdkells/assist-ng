# ATS And State Machines

## Trust Score Components

ATS components:

- Identity trust: 20 percent
- Financial stability: 20 percent
- Contribution reliability: 35 percent
- Community trust: 15 percent
- Wallet discipline: 10 percent

Display example:

- ATS score: 845
- Confidence: High
- Verification tier: Premium

## ATS Events

- On-time payment: +2
- Paid during grace: 0
- Default: -8
- Recovery: +1 per week for 4 weeks

## Cycle States

Allowed states:

- COLLECTING
- GRACE
- READY_TO_PAY
- PAYOUT_PENDING
- PAID
- NEEDS_ATTENTION
- MEMBER_EXIT_REVIEW

## Collection And Payout Flow

1. Members fund wallet
2. Assist NG debits wallet
3. Funds move into group holding balance
4. Full collection is required
5. Payout is initiated
6. Platform fee is withdrawn
7. Recipient payout is withdrawn

Payout protection:

- No payout until full collection
- No payout override
- Full audit logging
- Idempotent payout processing

## Enforcement Modes

Enforcement mode is selected by admin and locked after group start.

Lenient:

- 24-hour grace
- No late fee
- Small ATS penalty

Standard:

- 24-hour grace
- Fixed late fee
- Medium ATS penalty

Strict:

- No grace
- Immediate default
- Larger ATS penalty

## Default Flow

If member fails contribution:

- Cycle pauses
- Payout is blocked
- ATS penalty is applied

Recovery debit eligibility:

- Member already received payout
- Member consented to Mono debit mandate
- All grace periods expired

Recovery trigger:

- System only

Not triggered by:

- Group admin
- Platform admin
- Other members

Recovery process:

1. Contribution due
2. Wallet debit failed
3. Grace period
4. Extended grace
5. Default confirmed
6. Check prior payout
7. Recovery debit attempt

Recovery limits:

- Recover only amount owed
- Maximum 3 attempts
- Maximum 30 days
- Member notified before attempt

## Governance

Order changes:

- Admin proposes
- Members vote
- Quorum is 50 percent plus 1
- Voting duration is 24 hours
- Maximum 2 extensions
- Changes apply to future cycles only

Exceptional member exit:

- Triggers: death, incapacity, permanent inability to continue
- State: MEMBER_EXIT_REVIEW
- Vote duration: 48 hours
- Options: continue without member or terminate group

If group continues:

- Remove member
- Recalculate future schedule
- No forced member top-up

## Audit Logging

Every critical action must record:

- User
- Action
- Timestamp
- Previous value
- New value
- Entity affected

Audit logs are immutable and non-editable.
