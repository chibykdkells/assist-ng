// Type-only import, so this stays erased at compile time and never forms a
// runtime cycle with index.ts re-exporting this module.
import type { P2PAgreementType, P2PScheduleFrequency } from "./index";

/**
 * Client-side mirror of the API's agreement-type spec
 * (apps/api/src/modules/p2p-agreements/agreement-types.ts). The API remains the
 * source of truth and revalidates everything; this exists so a form can ask for
 * the right fields and name the parties correctly before a round trip.
 *
 * Lives in @assist/shared rather than in either app because web and mobile both
 * render this flow — a per-app copy would drift, and the labels are exactly the
 * thing that must not (a tenancy form asking for a "borrower" is the bug).
 */
export type AgreementTypeUi = {
  type: P2PAgreementType;
  label: string;
  tagline: string;
  icon: string;
  documentTitle: string;
  obligeeLabel: string;
  obligorLabel: string;
  /** Null when the type has no subject field. */
  subjectLabel: string | null;
  subjectPlaceholder: string;
  amountLabel: string;
  amountHint: string;
  counterpartyLabel: string;
  allowedFrequencies: P2PScheduleFrequency[];
  supportsDeposit: boolean;
  supportsInterest: boolean;
  /** Whether the lender's wallet funds the borrower on acceptance. */
  disbursesOnAcceptance: boolean;
  termLabel: string;
};

export const AGREEMENT_TYPES: AgreementTypeUi[] = [
  {
    type: "LENDING",
    label: "Lending",
    tagline: "Lend money to someone you trust",
    icon: "₦",
    documentTitle: "Personal Lending Agreement",
    obligeeLabel: "Lender",
    obligorLabel: "Borrower",
    subjectLabel: null,
    subjectPlaceholder: "",
    amountLabel: "Principal amount",
    amountHint: "What you're lending",
    counterpartyLabel: "Borrower",
    allowedFrequencies: ["ONE_OFF"],
    supportsDeposit: false,
    supportsInterest: true,
    disbursesOnAcceptance: true,
    termLabel: "Repayments"
  },
  {
    type: "RENT",
    label: "Rent",
    tagline: "Let a property to a tenant",
    icon: "⌂",
    documentTitle: "Tenancy Agreement",
    obligeeLabel: "Landlord",
    obligorLabel: "Tenant",
    subjectLabel: "Property address",
    subjectPlaceholder: "Flat 3, 12 Adeola Odeku Street, Victoria Island, Lagos",
    amountLabel: "Rent per year",
    amountHint: "One year's rent, paid in advance",
    counterpartyLabel: "Tenant",
    // ANNUAL first — Nigerian rent is paid yearly and upfront.
    allowedFrequencies: ["ANNUAL", "QUARTERLY", "MONTHLY"],
    supportsDeposit: true,
    supportsInterest: false,
    disbursesOnAcceptance: false,
    termLabel: "Tenancy"
  },
  {
    type: "SERVICE",
    label: "Service",
    tagline: "Contract work for a client",
    icon: "◫",
    documentTitle: "Service Agreement",
    obligeeLabel: "Contractor",
    obligorLabel: "Client",
    subjectLabel: "Scope of work",
    subjectPlaceholder: "Rewire the shop and install 4 sockets",
    amountLabel: "Fee",
    amountHint: "What the client pays",
    counterpartyLabel: "Client",
    allowedFrequencies: ["ONE_OFF", "MONTHLY"],
    supportsDeposit: false,
    supportsInterest: false,
    disbursesOnAcceptance: false,
    termLabel: "Payment"
  },
  {
    type: "INSTALLMENT",
    label: "Installment",
    tagline: "Sell goods paid off over time",
    icon: "▤",
    documentTitle: "Installment Purchase Agreement",
    obligeeLabel: "Seller",
    obligorLabel: "Buyer",
    subjectLabel: "Goods",
    subjectPlaceholder: "Hisense 43\" TV, serial HS-40213",
    amountLabel: "Amount per installment",
    amountHint: "What the buyer pays each period",
    counterpartyLabel: "Buyer",
    allowedFrequencies: ["MONTHLY", "QUARTERLY", "ANNUAL"],
    supportsDeposit: true,
    supportsInterest: false,
    disbursesOnAcceptance: false,
    termLabel: "Installments"
  },
  {
    type: "SALARY_ADVANCE",
    label: "Salary advance",
    tagline: "Advance salary to an employee",
    icon: "◷",
    documentTitle: "Salary Advance Agreement",
    obligeeLabel: "Employer",
    obligorLabel: "Employee",
    subjectLabel: "Role",
    subjectPlaceholder: "Sales assistant, Ikeja branch",
    amountLabel: "Repayment per month",
    amountHint: "Deducted or paid back each month",
    counterpartyLabel: "Employee",
    allowedFrequencies: ["MONTHLY"],
    supportsDeposit: false,
    supportsInterest: false,
    disbursesOnAcceptance: false,
    termLabel: "Repayments"
  }
];

export function uiSpecFor(type: P2PAgreementType): AgreementTypeUi {
  return AGREEMENT_TYPES.find((spec) => spec.type === type) ?? AGREEMENT_TYPES[0];
}

export const FREQUENCY_LABELS: Record<P2PScheduleFrequency, string> = {
  ONE_OFF: "One-off",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  ANNUAL: "Yearly"
};

/** Noun for one period, used in "× 2 years" style summaries. */
export const PERIOD_NOUNS: Record<P2PScheduleFrequency, string> = {
  ONE_OFF: "payment",
  MONTHLY: "month",
  QUARTERLY: "quarter",
  ANNUAL: "year"
};
