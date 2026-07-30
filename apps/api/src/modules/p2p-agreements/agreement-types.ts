import type { P2PAgreementType, P2PScheduleFrequency } from "@prisma/client";
import { countryLabel } from "../../common/country";

/**
 * Assist is a trust-score platform, not a lending app. Reliability outside
 * borrowing — paying rent, clearing installments, delivering contracted work —
 * is just as strong a signal, and for most Nigerians a far more common one. A
 * tenant with eight years of on-time rent has demonstrated more than a borrower
 * with one repaid loan, but only lending used to count.
 *
 * This module holds everything that varies by agreement type: party naming,
 * schedule shape, and the generated document. The service stays type-agnostic
 * and asks here.
 */

export type AgreementTypeSpec = {
  type: P2PAgreementType;
  /** Document title and nav-facing label. */
  label: string;
  documentTitle: string;
  /** Party owed — lender/landlord/seller/employer/client. */
  obligeeLabel: string;
  /** Party who owes — borrower/tenant/buyer/employee/contractor. */
  obligorLabel: string;
  /** What `subjectReference` means for this type; null if it doesn't apply. */
  subjectLabel: string | null;
  /** Label for the per-period amount. */
  amountLabel: string;
  /** Cadences a user may pick, first entry being the default. */
  allowedFrequencies: P2PScheduleFrequency[];
  /**
   * Only LENDING moves money when accepted: the lender's wallet funds the
   * borrower's. Every other type records an obligation that already exists in
   * the real world — a landlord does not pay their tenant on signing.
   */
  disbursesOnAcceptance: boolean;
  /** Deposits/caution fees apply to tenancy, not to loans. */
  supportsDeposit: boolean;
};

export const AGREEMENT_TYPE_SPECS: Record<P2PAgreementType, AgreementTypeSpec> = {
  LENDING: {
    type: "LENDING",
    label: "Lending",
    documentTitle: "Personal Lending Agreement",
    obligeeLabel: "Lender",
    obligorLabel: "Borrower",
    subjectLabel: null,
    amountLabel: "Principal",
    allowedFrequencies: ["ONE_OFF"],
    disbursesOnAcceptance: true,
    supportsDeposit: false
  },
  RENT: {
    type: "RENT",
    label: "Rent / Tenancy",
    documentTitle: "Tenancy Agreement",
    obligeeLabel: "Landlord",
    obligorLabel: "Tenant",
    subjectLabel: "Property",
    amountLabel: "Rent per period",
    // ANNUAL leads deliberately — see scheduleFrequency in schema.prisma.
    allowedFrequencies: ["ANNUAL", "QUARTERLY", "MONTHLY"],
    disbursesOnAcceptance: false,
    supportsDeposit: true
  },
  SERVICE: {
    type: "SERVICE",
    label: "Service / Contract work",
    documentTitle: "Service Agreement",
    obligeeLabel: "Contractor",
    obligorLabel: "Client",
    subjectLabel: "Scope of work",
    amountLabel: "Fee",
    allowedFrequencies: ["ONE_OFF", "MONTHLY"],
    disbursesOnAcceptance: false,
    supportsDeposit: false
  },
  INSTALLMENT: {
    type: "INSTALLMENT",
    label: "Installment purchase",
    documentTitle: "Installment Purchase Agreement",
    obligeeLabel: "Seller",
    obligorLabel: "Buyer",
    subjectLabel: "Goods",
    amountLabel: "Installment amount",
    allowedFrequencies: ["MONTHLY", "QUARTERLY", "ANNUAL"],
    disbursesOnAcceptance: false,
    supportsDeposit: true
  },
  SALARY_ADVANCE: {
    type: "SALARY_ADVANCE",
    label: "Salary advance",
    documentTitle: "Salary Advance Agreement",
    obligeeLabel: "Employer",
    obligorLabel: "Employee",
    subjectLabel: "Role",
    amountLabel: "Repayment per period",
    allowedFrequencies: ["MONTHLY"],
    // The employer hands over the advance outside Assist (usually with payroll),
    // so acceptance records the repayment obligation rather than moving funds.
    disbursesOnAcceptance: false,
    supportsDeposit: false
  }
};

export function specFor(type: P2PAgreementType): AgreementTypeSpec {
  return AGREEMENT_TYPE_SPECS[type] ?? AGREEMENT_TYPE_SPECS.LENDING;
}

const FREQUENCY_LABELS: Record<P2PScheduleFrequency, string> = {
  ONE_OFF: "one-off",
  MONTHLY: "monthly",
  QUARTERLY: "quarterly",
  ANNUAL: "annual"
};

export function frequencyLabel(frequency: P2PScheduleFrequency) {
  return FREQUENCY_LABELS[frequency] ?? "one-off";
}

/** Noun for a single period, for "per year" / "per month" phrasing. */
const PERIOD_NOUNS: Record<P2PScheduleFrequency, string> = {
  ONE_OFF: "payment",
  MONTHLY: "month",
  QUARTERLY: "quarter",
  ANNUAL: "year"
};

export function periodNoun(frequency: P2PScheduleFrequency) {
  return PERIOD_NOUNS[frequency] ?? "period";
}

/** Calendar-correct period advance; clamps day-of-month overflow (Jan 31 → Feb 28). */
export function addPeriods(start: Date, frequency: P2PScheduleFrequency, count: number): Date {
  const next = new Date(start.getTime());
  if (frequency === "ONE_OFF" || count === 0) return next;
  const monthsPer = frequency === "MONTHLY" ? 1 : frequency === "QUARTERLY" ? 3 : 12;
  const targetDay = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + monthsPer * count);
  const lastDayOfTargetMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(targetDay, lastDayOfTargetMonth));
  return next;
}

export type PlannedPeriod = {
  sequence: number;
  amountDue: number;
  dueAt: Date;
  periodStart: Date;
  periodEnd: Date;
};

/**
 * Expands an agreement into its dated obligations.
 *
 * Scheduled types are paid IN ADVANCE: a period's dueAt is the first day of the
 * span it covers, not the last. That is how Nigerian rent works — year two's
 * rent falls due on the anniversary, at the start of the year it buys — and
 * getting it backwards would mark every punctual tenant late by a full term.
 */
export function planSchedule(input: {
  frequency: P2PScheduleFrequency;
  periodCount: number;
  amountPerPeriod: number;
  startAt: Date;
  /** One-off types carry their own end-dated due date rather than a cadence. */
  oneOffDueAt: Date;
  oneOffAmount: number;
}): PlannedPeriod[] {
  if (input.frequency === "ONE_OFF" || input.periodCount <= 1) {
    const isOneOff = input.frequency === "ONE_OFF";
    const periodStart = input.startAt;
    const periodEnd = isOneOff ? input.oneOffDueAt : addPeriods(input.startAt, input.frequency, 1);
    return [
      {
        sequence: 1,
        amountDue: isOneOff ? input.oneOffAmount : input.amountPerPeriod,
        // A one-off loan is due at the END of its term; a single-period tenancy
        // is still paid upfront.
        dueAt: isOneOff ? input.oneOffDueAt : input.startAt,
        periodStart,
        periodEnd
      }
    ];
  }

  return Array.from({ length: input.periodCount }, (_, index) => {
    const periodStart = addPeriods(input.startAt, input.frequency, index);
    const periodEnd = addPeriods(input.startAt, input.frequency, index + 1);
    return {
      sequence: index + 1,
      amountDue: input.amountPerPeriod,
      dueAt: periodStart,
      periodStart,
      periodEnd
    };
  });
}

const ngDate = (value: Date) =>
  value.toLocaleDateString("en-NG", { day: "2-digit", month: "long", year: "numeric" });
const ngn = (value: number) => `NGN ${value.toLocaleString()}`;

export type DocumentInput = {
  type: P2PAgreementType;
  obligeeName: string;
  obligorName: string;
  principalAmount: number;
  interestAmount: number;
  totalRepayable: number;
  depositAmount: number | null;
  subjectReference: string | null;
  purpose: string | null;
  frequency: P2PScheduleFrequency;
  periodCount: number;
  startAt: Date | null;
  dueAt: Date;
  governingLawCountry: string;
  schedule: PlannedPeriod[];
};

/**
 * Builds the agreement document. Each type gets clauses that match what it
 * actually is — a tenancy agreement that talked about "principal" and
 * "disbursement" would be worthless to a landlord, and would not survive
 * contact with a Nigerian court.
 */
export function buildAgreementDocument(input: DocumentInput): string {
  const spec = specFor(input.type);
  const country = countryLabel(input.governingLawCountry);
  const isNigeria = input.governingLawCountry.trim().toUpperCase() === "NG";
  const generatedDate = ngDate(new Date());
  const evidenceClause = isNigeria
    ? "Electronic acceptance and records are recognised as admissible evidence under the Evidence Act 2011 (Nigeria)."
    : "Electronic acceptance and records may be relied upon as evidence under applicable local law.";

  const clauses = [
    ...typeClauses(input, spec),
    `ACCEPTANCE\nBy accepting this agreement through the Assist review link, the ${spec.obligorLabel} confirms the terms above and the contact details used for future notices. ${evidenceClause}`,
    `GOVERNING LAW\nThis agreement is governed by the laws of ${country}. Enforceability and remedies depend on applicable law, the available evidence, and the decision of any competent court or dispute-resolution body.`,
    "RECORD INTEGRITY\nAssist stores the accepted document hash so the accepted version can be verified against later edits or disputes."
  ].map((clause, index) => `${index + 1}. ${clause}`);

  return [
    spec.documentTitle,
    "",
    `This ${spec.documentTitle} is made under the laws of ${country} and records the terms agreed between the parties below.`,
    "",
    "PARTIES",
    `${spec.obligeeLabel}: ${input.obligeeName}`,
    `${spec.obligorLabel}: ${input.obligorName}`,
    ...(input.subjectReference && spec.subjectLabel
      ? [`${spec.subjectLabel.toUpperCase()}: ${input.subjectReference}`]
      : []),
    `Date prepared: ${generatedDate}`,
    "",
    ...clauses,
    ...scheduleTable(input),
    "",
    `Generated by Assist on ${generatedDate}.`
  ].join("\n");
}

function scheduleTable(input: DocumentInput): string[] {
  if (input.frequency === "ONE_OFF" || input.schedule.length <= 1) return [];
  return [
    "",
    "PAYMENT SCHEDULE",
    ...input.schedule.map(
      (period) =>
        `${period.sequence}. ${ngn(period.amountDue)} due ${ngDate(period.dueAt)} — covers ${ngDate(
          period.periodStart
        )} to ${ngDate(period.periodEnd)}.`
    )
  ];
}

function typeClauses(input: DocumentInput, spec: AgreementTypeSpec): string[] {
  const unit = periodNoun(input.frequency);
  const term = input.periodCount > 1 ? `${input.periodCount} ${unit}s` : `one ${unit}`;

  switch (input.type) {
    case "RENT":
      return [
        `PROPERTY\nThe ${spec.obligeeLabel} lets to the ${spec.obligorLabel} the property at ${
          input.subjectReference || "the address recorded by the parties"
        }.`,
        `RENT\nThe rent is ${ngn(input.principalAmount)} per ${unit}, payable in advance.`,
        `TERM\nThe tenancy runs for ${term}${input.startAt ? `, commencing ${ngDate(input.startAt)}` : ""}, for a total of ${ngn(
          input.totalRepayable
        )}.`,
        `PAYMENT IN ADVANCE\nEach period's rent falls due on the first day of the period it covers. The ${spec.obligorLabel} is not in arrears for a period that has not yet begun.`,
        ...(input.depositAmount
          ? [
              `SECURITY DEPOSIT\nA deposit of ${ngn(
                input.depositAmount
              )} is held by the ${spec.obligeeLabel} against damage or unpaid rent, refundable at the end of the tenancy less any lawful deductions. Assist does not hold or transfer this deposit.`
            ]
          : []),
        `PAYMENT RECORD\nRent paid through Assist is recorded against the period it settles, building the ${spec.obligorLabel}'s verified payment history.`,
        `PURPOSE\n${input.purpose || "Residential or commercial tenancy recorded by the parties."}`
      ];

    case "INSTALLMENT":
      return [
        `GOODS\nThe ${spec.obligeeLabel} sells to the ${spec.obligorLabel}: ${
          input.subjectReference || "the goods recorded by the parties"
        }.`,
        `PRICE AND INSTALLMENTS\nThe total price is ${ngn(input.totalRepayable)}, payable in ${term} of ${ngn(
          input.principalAmount
        )} each${input.startAt ? `, commencing ${ngDate(input.startAt)}` : ""}.`,
        ...(input.depositAmount
          ? [`DEPOSIT\nA deposit of ${ngn(input.depositAmount)} has been paid by the ${spec.obligorLabel} toward the price.`]
          : []),
        `TITLE\nTitle to the goods passes to the ${spec.obligorLabel} once the final installment is settled, unless the parties agree otherwise in writing.`,
        `PURPOSE\n${input.purpose || "Installment purchase recorded by the parties."}`
      ];

    case "SERVICE":
      return [
        `SCOPE OF WORK\nThe ${spec.obligeeLabel} agrees to perform: ${
          input.subjectReference || "the work recorded by the parties"
        }.`,
        `FEE\nThe ${spec.obligorLabel} agrees to pay ${ngn(input.totalRepayable)}${
          input.periodCount > 1 ? ` across ${term} of ${ngn(input.principalAmount)} each` : ""
        }.`,
        `PAYMENT\nPayment falls due ${
          input.periodCount > 1 ? "on each scheduled date" : `on or before ${ngDate(input.dueAt)}`
        }.`,
        `PURPOSE\n${input.purpose || "Contracted work recorded by the parties."}`
      ];

    case "SALARY_ADVANCE":
      return [
        `ADVANCE\nThe ${spec.obligeeLabel} has advanced ${ngn(input.totalRepayable)} to the ${spec.obligorLabel}${
          input.subjectReference ? ` (${input.subjectReference})` : ""
        }.`,
        `REPAYMENT\nThe ${spec.obligorLabel} agrees to repay ${ngn(input.principalAmount)} per ${unit} across ${term}${
          input.startAt ? `, commencing ${ngDate(input.startAt)}` : ""
        }.`,
        `DEDUCTION\nRepayments may be made directly or by deduction from salary where the parties have agreed and applicable employment law permits.`,
        `PURPOSE\n${input.purpose || "Salary advance recorded by the parties."}`
      ];

    case "LENDING":
    default:
      return [
        `PRINCIPAL\nThe ${spec.obligeeLabel} agrees to lend ${ngn(input.principalAmount)} to the ${spec.obligorLabel} through Assist wallet rails where available.`,
        `INTEREST OR FEE\nThe ${spec.obligorLabel} agrees to pay interest or a fee of ${ngn(input.interestAmount)}.`,
        `TOTAL REPAYABLE\nThe ${spec.obligorLabel} agrees to repay a total of ${ngn(input.totalRepayable)}.`,
        `REPAYMENT\nThe ${spec.obligorLabel} agrees to repay the outstanding balance in full on or before ${ngDate(
          input.dueAt
        )}. Any part-payment recorded on Assist reduces the balance but does not vary the remaining obligation unless both parties agree in writing.`,
        `PURPOSE\n${input.purpose || "Personal lending purpose recorded by the parties."}`,
        "DISBURSEMENT\nFunds move only through wallet ledger entries after the Borrower accepts and holds an eligible wallet."
      ];
  }
}
