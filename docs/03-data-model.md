# Data Model

This is the starting schema for implementation. Field names can be adapted to the ORM convention selected by the backend team.

## Core Tables

### users

- id
- email
- phone
- password_hash
- first_name
- last_name
- date_of_birth
- state
- lga
- city
- address
- role
- verification_level
- status
- created_at
- updated_at

Do not store NIN or BVN.

### user_verifications

- id
- user_id
- email_verified_at
- phone_verified_at
- identity_verified_at
- financial_profile_verified_at
- trust_verified_at
- selfie_reference
- mono_connection_reference
- bank_ownership_verified_at
- created_at
- updated_at

### wallets

- id
- user_id
- provider
- provider_wallet_reference
- balance_cached
- status
- created_at
- updated_at

### wallet_transactions

- id
- wallet_id
- user_id
- provider_reference
- type
- amount
- currency
- status
- idempotency_key
- metadata
- created_at

### cooperatives

- id
- name
- description
- status
- created_by_user_id
- created_at
- updated_at

### cooperative_members

- id
- cooperative_id
- user_id
- role
- status
- joined_at

### groups

- id
- cooperative_id
- name
- contribution_amount
- currency
- frequency
- member_cap
- visibility
- collection_method
- trust_tier
- enforcement_mode
- payout_method
- status
- started_at
- created_by_user_id
- created_at
- updated_at

Locked after start:

- trust_tier
- enforcement_mode
- contribution_amount
- frequency
- member_cap
- payout_method

### group_members

- id
- group_id
- user_id
- role
- status
- payout_order
- joined_at
- removed_at

### group_join_consents

- id
- group_id
- user_id
- terms_version
- consented_at
- mono_connection_reference
- debit_mandate_reference
- trust_tier_seen
- recovery_rules_seen
- fee_structure_seen

### contribution_cycles

- id
- group_id
- cycle_number
- due_at
- grace_ends_at
- recipient_user_id
- state
- expected_total
- collected_total
- platform_fee_amount
- payout_amount
- created_at
- updated_at

### contribution_payments

- id
- cycle_id
- group_id
- user_id
- wallet_transaction_id
- amount
- due_at
- paid_at
- status
- failure_reason
- created_at
- updated_at

### payouts

- id
- cycle_id
- group_id
- recipient_user_id
- amount
- platform_fee_amount
- status
- provider_reference
- idempotency_key
- initiated_at
- completed_at
- failure_reason

### assist_scores

- id
- user_id
- score
- confidence
- identity_trust_score
- financial_stability_score
- contribution_reliability_score
- community_trust_score
- wallet_discipline_score
- calculated_at

### assist_score_events

- id
- user_id
- group_id
- cycle_id
- event_type
- points
- metadata
- created_at

### financial_profile_metrics

- id
- user_id
- salary_detected
- income_consistency_score
- account_activity_score
- credit_inflow_trend_score
- account_age_months
- calculated_at

Raw statements must not be stored.

### recovery_attempts

- id
- group_id
- cycle_id
- user_id
- amount
- attempt_number
- status
- provider_reference
- attempted_at
- failure_reason

### governance_proposals

- id
- group_id
- proposed_by_user_id
- type
- state
- payload
- quorum_required
- voting_starts_at
- voting_ends_at
- extension_count
- created_at
- resolved_at

### governance_votes

- id
- proposal_id
- user_id
- vote
- created_at

### notifications

- id
- user_id
- type
- title
- body
- channel
- status
- sent_at
- created_at

### audit_logs

- id
- actor_user_id
- action
- entity_type
- entity_id
- previous_value
- new_value
- ip_address
- user_agent
- created_at

Audit logs are immutable and non-editable.

