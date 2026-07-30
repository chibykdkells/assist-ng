import { addPeriods, buildAgreementDocument, planSchedule, specFor } from "./agreement-types";

const iso = (value: Date) => value.toISOString().slice(0, 10);

describe("agreement type specs", () => {
  it("disburses on acceptance for LENDING only", () => {
    // The load-bearing rule of the whole generalisation: a landlord must never
    // pay their tenant on signing, nor a seller their buyer.
    expect(specFor("LENDING").disbursesOnAcceptance).toBe(true);
    for (const type of ["RENT", "SERVICE", "INSTALLMENT", "SALARY_ADVANCE"] as const) {
      expect(specFor(type).disbursesOnAcceptance).toBe(false);
    }
  });

  it("defaults rent to an annual cadence", () => {
    // Nigerian rent is paid yearly and upfront; monthly is the exception.
    expect(specFor("RENT").allowedFrequencies[0]).toBe("ANNUAL");
  });

  it("falls back to LENDING for an unknown type", () => {
    expect(specFor("NONSENSE" as never).type).toBe("LENDING");
  });
});

describe("addPeriods", () => {
  it("clamps day-of-month overflow instead of skipping a month", () => {
    // Jan 31 + 1 month is Feb 28, not Mar 3 — naive setMonth() rolls over and
    // would silently shift every subsequent due date.
    expect(iso(addPeriods(new Date("2027-01-31"), "MONTHLY", 1))).toBe("2027-02-28");
    expect(iso(addPeriods(new Date("2028-01-31"), "MONTHLY", 1))).toBe("2028-02-29");
    expect(iso(addPeriods(new Date("2026-08-31"), "MONTHLY", 1))).toBe("2026-09-30");
    expect(iso(addPeriods(new Date("2028-02-29"), "ANNUAL", 1))).toBe("2029-02-28");
  });

  it("steps quarters and years", () => {
    expect(iso(addPeriods(new Date("2026-08-01"), "QUARTERLY", 2))).toBe("2027-02-01");
    expect(iso(addPeriods(new Date("2026-08-01"), "ANNUAL", 2))).toBe("2028-08-01");
  });

  it("does not move a one-off date", () => {
    expect(iso(addPeriods(new Date("2026-08-01"), "ONE_OFF", 3))).toBe("2026-08-01");
  });
});

describe("planSchedule", () => {
  const rentArgs = {
    frequency: "ANNUAL" as const,
    periodCount: 2,
    amountPerPeriod: 2_000_000,
    startAt: new Date("2026-08-01"),
    oneOffDueAt: new Date("2028-08-01"),
    oneOffAmount: 4_000_000
  };

  it("expands a 2-year Nigerian tenancy into two annual obligations", () => {
    const schedule = planSchedule(rentArgs);
    expect(schedule).toHaveLength(2);
    expect(schedule.map((period) => period.amountDue)).toEqual([2_000_000, 2_000_000]);
  });

  it("falls each period due at the START of the span it covers (paid in advance)", () => {
    // Rent for year two falls due on the anniversary, not at the end of year
    // two. Getting this backwards would mark every punctual tenant a year late.
    const schedule = planSchedule(rentArgs);
    expect(iso(schedule[0].dueAt)).toBe("2026-08-01");
    expect(iso(schedule[1].dueAt)).toBe("2027-08-01");
    expect(iso(schedule[0].periodStart)).toBe("2026-08-01");
    expect(iso(schedule[0].periodEnd)).toBe("2027-08-01");
    expect(iso(schedule[1].periodEnd)).toBe("2028-08-01");
  });

  it("gives a one-off loan a single period due at the END of its term", () => {
    const schedule = planSchedule({
      frequency: "ONE_OFF",
      periodCount: 1,
      amountPerPeriod: 50_000,
      startAt: new Date("2026-07-15"),
      oneOffDueAt: new Date("2026-10-15"),
      oneOffAmount: 55_000
    });
    expect(schedule).toHaveLength(1);
    expect(iso(schedule[0].dueAt)).toBe("2026-10-15");
    // The one-off period carries principal + interest, not the bare principal.
    expect(schedule[0].amountDue).toBe(55_000);
  });

  it("expands a monthly installment plan one row per month", () => {
    const schedule = planSchedule({
      frequency: "MONTHLY",
      periodCount: 6,
      amountPerPeriod: 25_000,
      startAt: new Date("2026-07-15"),
      oneOffDueAt: new Date("2027-01-15"),
      oneOffAmount: 150_000
    });
    expect(schedule.map((period) => iso(period.dueAt))).toEqual([
      "2026-07-15",
      "2026-08-15",
      "2026-09-15",
      "2026-10-15",
      "2026-11-15",
      "2026-12-15"
    ]);
  });
});

describe("buildAgreementDocument", () => {
  const base = {
    obligeeName: "Adaeze Okafor",
    obligorName: "Chinedu Balogun",
    interestAmount: 0,
    depositAmount: null as number | null,
    purpose: null as string | null,
    governingLawCountry: "NG",
    startAt: new Date("2026-08-01"),
    dueAt: new Date("2028-08-01")
  };

  const rentSchedule = planSchedule({
    frequency: "ANNUAL",
    periodCount: 2,
    amountPerPeriod: 2_000_000,
    startAt: new Date("2026-08-01"),
    oneOffDueAt: new Date("2028-08-01"),
    oneOffAmount: 4_000_000
  });

  const rentDoc = (overrides: Partial<Parameters<typeof buildAgreementDocument>[0]> = {}) =>
    buildAgreementDocument({
      ...base,
      type: "RENT",
      principalAmount: 2_000_000,
      totalRepayable: 4_000_000,
      subjectReference: "Flat 3, 12 Adeola Odeku Street, Victoria Island, Lagos",
      frequency: "ANNUAL",
      periodCount: 2,
      schedule: rentSchedule,
      ...overrides
    });

  it("issues a tenancy agreement, not a loan in disguise", () => {
    const doc = rentDoc();
    expect(doc.split("\n")[0]).toBe("Tenancy Agreement");
    expect(doc).toContain("Landlord: Adaeze Okafor");
    expect(doc).toContain("Tenant: Chinedu Balogun");
    // A tenancy that talked about borrowers and disbursement would be worthless
    // to a landlord and would not survive a Nigerian court.
    expect(doc).not.toMatch(/borrower/i);
    expect(doc).not.toMatch(/disburse/i);
    expect(doc).not.toMatch(/principal/i);
  });

  it("states rent per year, payable in advance, and lists the property", () => {
    const doc = rentDoc();
    expect(doc).toContain("The rent is NGN 2,000,000 per year, payable in advance.");
    expect(doc).toContain("Adeola Odeku");
    expect(doc).toContain("The tenancy runs for 2 years");
  });

  it("prints the payment schedule with the span each payment buys", () => {
    const doc = rentDoc();
    expect(doc).toContain("PAYMENT SCHEDULE");
    expect(doc).toContain("NGN 2,000,000 due 01 August 2026 — covers 01 August 2026 to 01 August 2027.");
    expect(doc).toContain("NGN 2,000,000 due 01 August 2027 — covers 01 August 2027 to 01 August 2028.");
  });

  it("records a deposit only when one was agreed", () => {
    expect(rentDoc()).not.toMatch(/SECURITY DEPOSIT/);
    const withDeposit = rentDoc({ depositAmount: 500_000 });
    expect(withDeposit).toContain("SECURITY DEPOSIT");
    expect(withDeposit).toContain("NGN 500,000");
    // Assist never touches the deposit; the document must not imply otherwise.
    expect(withDeposit).toContain("Assist does not hold or transfer this deposit.");
  });

  it("uses the right cadence noun for a quarterly tenancy", () => {
    const doc = rentDoc({
      frequency: "QUARTERLY",
      periodCount: 4,
      principalAmount: 500_000,
      totalRepayable: 2_000_000,
      schedule: planSchedule({
        frequency: "QUARTERLY",
        periodCount: 4,
        amountPerPeriod: 500_000,
        startAt: new Date("2026-08-01"),
        oneOffDueAt: new Date("2027-08-01"),
        oneOffAmount: 2_000_000
      })
    });
    expect(doc).toContain("The rent is NGN 500,000 per quarter, payable in advance.");
    expect(doc).toContain("The tenancy runs for 4 quarters");
  });

  it("leaves the lending document unchanged", () => {
    const doc = buildAgreementDocument({
      ...base,
      type: "LENDING",
      principalAmount: 50_000,
      interestAmount: 5_000,
      totalRepayable: 55_000,
      subjectReference: null,
      frequency: "ONE_OFF",
      periodCount: 1,
      startAt: null,
      dueAt: new Date("2026-10-15"),
      schedule: planSchedule({
        frequency: "ONE_OFF",
        periodCount: 1,
        amountPerPeriod: 50_000,
        startAt: new Date("2026-07-15"),
        oneOffDueAt: new Date("2026-10-15"),
        oneOffAmount: 55_000
      })
    });
    expect(doc.split("\n")[0]).toBe("Personal Lending Agreement");
    expect(doc).toContain("Lender: Adaeze Okafor");
    expect(doc).toContain("Borrower: Chinedu Balogun");
    expect(doc).toContain("DISBURSEMENT");
    // A single-period agreement gets no schedule table.
    expect(doc).not.toContain("PAYMENT SCHEDULE");
  });

  it("names the parties correctly for each remaining type", () => {
    const forType = (type: "SERVICE" | "INSTALLMENT" | "SALARY_ADVANCE") =>
      buildAgreementDocument({
        ...base,
        type,
        principalAmount: 25_000,
        totalRepayable: 150_000,
        subjectReference: "subject",
        frequency: "MONTHLY",
        periodCount: 6,
        schedule: rentSchedule
      });

    expect(forType("SERVICE")).toContain("Contractor: Adaeze Okafor");
    expect(forType("SERVICE")).toContain("Client: Chinedu Balogun");
    expect(forType("INSTALLMENT")).toContain("Seller: Adaeze Okafor");
    expect(forType("INSTALLMENT")).toContain("Buyer: Chinedu Balogun");
    expect(forType("SALARY_ADVANCE")).toContain("Employer: Adaeze Okafor");
    expect(forType("SALARY_ADVANCE")).toContain("Employee: Chinedu Balogun");
  });
});
