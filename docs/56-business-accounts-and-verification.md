# Business Accounts: Minimum Requirements, Gating, and the Verified Badge

Decisions recorded July 2026, following the debtor-book/customer-book slices.

## Principle: gate money and reach, never record-keeping

A market trader documenting her own sales is exercising a right, not a
privilege — blocking that behind paperwork kills adoption at the door. What
must be gated is anything that touches other people's money or lets an
identity speak with borrowed authority.

## What a business needs at each stage

| Stage | Required | Unlocks |
| --- | --- | --- |
| **Sign up** | Owner's name, business name (as customers know it), email, phone, password | Full record-keeping core: invoices & receipts, customer book, debtor book, trade-credit documentation, WhatsApp reminders |
| **Personal KYC** (owner's NIN/BVN — existing identity flow) | Identity verification | Higher trade limits, trust-score growth, group/wallet features — the person is proven even if the business is informal |
| **Business verification** (CAC RC/BN number) | `BusinessProfile.verifiedAt` | The ✓ Verified Business badge on every customer-facing surface; later: corporate bank payouts (Fintapay), higher exposure caps |

## Registered vs unregistered businesses

- **Unregistered (sole traders)** are first-class users, not a degraded tier.
  They operate under the owner's personal identity: personal KYC applies,
  their business name still appears on invoices and messages — just without
  the badge. Most Nigerian micro-businesses start here; the product must not
  punish that.
- **Registered businesses** add their CAC number in Account → Business. In
  this environment a well-formed RC/BN number verifies immediately (mock —
  same convention as OTP); production swaps in a CAC lookup provider
  (Dojah/Mono/Verified.Africa) that matches number against business name
  before setting `verifiedAt`.
- **Entities and admins**: a registered business is an entity, and the current
  model (one owner account) is a simplification. Multi-admin for business
  accounts (owner invites staff with roles like "can send invoices" but "cannot
  record payments") is a planned slice — the cooperative module's multi-admin
  governance is the pattern to reuse.

## The Verified Business badge

The badge is the *reason* to verify — it converts verification from a chore
into marketing. It appears wherever a customer sees the business:

- Invoice/receipt PDFs (header, next to the business name)
- WhatsApp agreement invites, payment reminders, and receipts
  ("Sent via Assist · ✓ Verified Business")
- The public agreement page (badge beside the business name)

Rule: the badge is earned by CAC verification only — never sold, never
granted manually. The moment customers can't trust the badge, it's worthless
to everyone who earned it.

## Signup data (what we ask, what we don't)

Ask at signup (business accounts): owner first/last name, business name,
email, phone (typed in local format — the system normalises 0803… to +234…
server-side), password. Nothing else.

Deliberately NOT at signup: CAC number, address, bank details, NIN/BVN.
Each is requested at the moment it unlocks something the business wants
(badge, payouts, limits) — progressive disclosure keeps the funnel wide.
