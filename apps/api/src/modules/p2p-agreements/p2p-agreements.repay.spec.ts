import { BadRequestException, ConflictException } from "@nestjs/common";
import { P2PAgreementsService } from "./p2p-agreements.service";

/**
 * Regression cover for the payment money-safety invariants. A prior version
 * debited the payer and, when the payee had no wallet, silently credited nobody
 * — the payer's money vanished and the period was still marked paid. These
 * tests pin the two rules that prevent that:
 *
 *   1. A WALLET payment never debits unless BOTH wallets exist.
 *   2. A payment reported as made outside Assist moves no money and settles
 *      nothing until the payee confirms it.
 */

const FUTURE = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

function activeRentAgreement(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-07-01T00:00:00.000Z");
  return {
    id: "agr-1",
    agreementType: "RENT",
    lenderId: "landlord-1",
    borrowerId: "tenant-1",
    principalAmount: 2_000_000,
    interestEnabled: false,
    interestAmount: 0,
    totalRepayable: 4_000_000,
    repaidTotal: 0,
    subjectReference: "Flat 3",
    depositAmount: null,
    scheduleFrequency: "ANNUAL",
    periodCount: 2,
    startAt: FUTURE,
    purpose: null,
    governingLawCountry: "NG",
    dueAt: FUTURE,
    status: "ACTIVE",
    proposedAt: now,
    respondedAt: null,
    completedAt: null,
    defaultedAt: null,
    reminderSentAt: null,
    borrowerPhone: null,
    borrowerWhatsappOptIn: false,
    whatsappInviteSentAt: null,
    createdAt: now,
    ...overrides
  };
}

type SchedulePeriodRow = {
  id: string;
  sequence: number;
  amountDue: number;
  amountPaid: number;
  dueAt: Date;
};

function makeService(opts: {
  balances?: Record<string, number | null>;
  agreement?: Record<string, unknown>;
  // Sum of PENDING (reported-but-unconfirmed) payments already on the agreement.
  pendingReportedSum?: number;
  // Open schedule periods for the settle path; defaults to none.
  periods?: SchedulePeriodRow[];
  // The repayment confirmRepayment()/settlePayment() load.
  repayment?: Record<string, unknown>;
}) {
  const balances = opts.balances ?? {};
  const agreementRow = () => activeRentAgreement(opts.agreement);

  const walletsService = {
    // null models "no wallet" — the exact condition the bug ignored.
    getBalance: jest.fn(async (userId: string) => (userId in balances ? balances[userId] : 0)),
    recordTransaction: jest.fn(async (input: { type: string }) => ({ id: "tx-1", type: input.type }))
  };
  const assistScoreService = { recordEvent: jest.fn(async () => undefined) };
  const auditService = { record: jest.fn(async () => undefined) };
  const notificationsService = { create: jest.fn(async () => undefined) };

  const repaymentRow = {
    id: "rep-1",
    amount: 2_000_000,
    method: "BANK_TRANSFER",
    confirmation: "PENDING",
    confirmationToken: "tok-1",
    paidAt: new Date(),
    agreement: agreementRow(),
    ...opts.repayment
  };

  const prisma = {
    p2PAgreement: {
      findUnique: jest.fn(async () => agreementRow()),
      update: jest.fn(async () => agreementRow())
    },
    p2PRepayment: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "rep-1",
        agreement: agreementRow(),
        ...data
      })),
      findUnique: jest.fn(async () => repaymentRow),
      findUniqueOrThrow: jest.fn(async () => repaymentRow),
      aggregate: jest.fn(async () => ({ _sum: { amount: opts.pendingReportedSum ?? 0 } })),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...repaymentRow, ...data }))
    },
    p2PSchedulePeriod: {
      findMany: jest.fn(async () => opts.periods ?? []),
      update: jest.fn(async () => ({}))
    },
    $queryRaw: jest.fn(async () => [{ nextval: BigInt(1) }])
  };

  const service = new P2PAgreementsService(
    assistScoreService as never,
    auditService as never,
    notificationsService as never,
    prisma as never,
    walletsService as never
  );
  return { service, walletsService, prisma };
}

const dto = (over: Record<string, unknown> = {}) => ({
  amount: 2_000_000,
  idempotencyKey: "idem-key-123456",
  ...over
});

describe("P2PAgreementsService.repay — money safety", () => {
  it("refuses a WALLET payment when the payee has no wallet, without debiting anyone", async () => {
    // Landlord never opened a wallet; tenant is funded. The old code debited the
    // tenant and credited no one.
    const { service, walletsService } = makeService({
      balances: { "landlord-1": null, "tenant-1": 3_000_000 }
    });

    await expect(service.repay("agr-1", "tenant-1", dto({ method: "WALLET" }))).rejects.toBeInstanceOf(
      BadRequestException
    );

    // The load-bearing assertion: not a single ledger write happened.
    expect(walletsService.recordTransaction).not.toHaveBeenCalled();
  });

  it("refuses a WALLET payment when the payer has insufficient balance, without debiting", async () => {
    const { service, walletsService } = makeService({
      balances: { "landlord-1": 0, "tenant-1": 500_000 }
    });

    await expect(service.repay("agr-1", "tenant-1", dto({ method: "WALLET" }))).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(walletsService.recordTransaction).not.toHaveBeenCalled();
  });

  it("records a paid-outside-Assist payment as PENDING, moving no money and settling nothing", async () => {
    const { service, walletsService, prisma } = makeService({
      balances: { "landlord-1": null, "tenant-1": 3_000_000 }
    });

    const result = await service.repay(
      "agr-1",
      "tenant-1",
      dto({ method: "BANK_TRANSFER", payerReference: "GTB/TRF/1" })
    );

    // No wallet movement at all.
    expect(walletsService.recordTransaction).not.toHaveBeenCalled();
    // Stored as an unverified claim awaiting the payee.
    expect(prisma.p2PRepayment.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ confirmation: "PENDING", method: "BANK_TRANSFER" }) })
    );
    // A PENDING payment gets a confirmation token; a WITNESSED one would not.
    const createArg = prisma.p2PRepayment.create.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(createArg.data.confirmationToken).toBeTruthy();
    expect(result.nextStep).toBe("AWAITING_PAYEE_CONFIRMATION");
    // The balance is untouched — nothing was settled.
    expect(prisma.p2PAgreement.update).not.toHaveBeenCalled();
  });

  it("debits then credits for a WALLET payment when both wallets exist", async () => {
    const { service, walletsService } = makeService({
      balances: { "landlord-1": 0, "tenant-1": 3_000_000 }
    });

    await service.repay("agr-1", "tenant-1", dto({ method: "WALLET" }));

    // Exactly one debit (payer) and one credit (payee).
    const types = walletsService.recordTransaction.mock.calls.map((c) => (c[0] as { type: string }).type);
    expect(types).toEqual(["DEBIT", "CREDIT"]);
  });
});

describe("P2PAgreementsService — over-credit protection for reported payments", () => {
  it("rejects a reported payment that would exceed the balance left after other pending reports", async () => {
    // Total 4M, nothing settled, but 3M is already reported-but-unconfirmed.
    // Only 1M is left to report; a second 2M report must be rejected.
    const { service, prisma } = makeService({
      balances: { "landlord-1": null, "tenant-1": 5_000_000 },
      pendingReportedSum: 3_000_000
    });

    await expect(
      service.repay("agr-1", "tenant-1", dto({ amount: 2_000_000, method: "BANK_TRANSFER" }))
    ).rejects.toBeInstanceOf(BadRequestException);

    // No duplicate report was written.
    expect(prisma.p2PRepayment.create).not.toHaveBeenCalled();
  });

  it("still allows a wallet payment even while a report is pending (wallet settles immediately)", async () => {
    // A pending REPORT shouldn't block paying the same balance for real through
    // the wallet — that actually settles, so it isn't a duplicate claim.
    const { service, prisma } = makeService({
      balances: { "landlord-1": 0, "tenant-1": 5_000_000 },
      pendingReportedSum: 3_000_000
    });

    await service.repay("agr-1", "tenant-1", dto({ amount: 2_000_000, method: "WALLET" }));
    expect(prisma.p2PRepayment.create).toHaveBeenCalled();
  });

  it("refuses to confirm a reported payment once the agreement is already fully settled", async () => {
    // The payee already confirmed another payment covering the whole obligation.
    const { service, prisma } = makeService({
      agreement: { repaidTotal: 4_000_000, totalRepayable: 4_000_000, status: "COMPLETED" },
      repayment: {
        confirmation: "PENDING",
        agreement: activeRentAgreement({
          repaidTotal: 4_000_000,
          totalRepayable: 4_000_000,
          status: "COMPLETED"
        })
      }
    });

    await expect(service.confirmRepayment({ repaymentId: "rep-1", userId: "landlord-1" })).rejects.toBeInstanceOf(
      ConflictException
    );

    // The duplicate was neither marked confirmed nor allowed to touch the balance.
    expect(prisma.p2PRepayment.update).not.toHaveBeenCalled();
    expect(prisma.p2PAgreement.update).not.toHaveBeenCalled();
  });

  it("credits repaidTotal by only what the schedule absorbs, never the raw amount", async () => {
    // Agreement has 1M outstanding (3M of 4M already paid) but the payer reports
    // a full 2M. Confirming must lift repaidTotal to 4M (the cap), not 5M.
    const { service, prisma } = makeService({
      agreement: { repaidTotal: 3_000_000, totalRepayable: 4_000_000 },
      periods: [
        // One open period worth 1M — the only thing left to settle.
        { id: "per-2", sequence: 2, amountDue: 1_000_000, amountPaid: 0, dueAt: FUTURE }
      ],
      repayment: {
        confirmation: "PENDING",
        amount: 2_000_000,
        agreement: activeRentAgreement({ repaidTotal: 3_000_000, totalRepayable: 4_000_000 })
      }
    });

    await service.confirmRepayment({ repaymentId: "rep-1", userId: "landlord-1" });

    // repaidTotal is lifted to the 4M cap (3M + 1M applied), not 5M (3M + 2M raw).
    const settled = prisma.p2PAgreement.update.mock.calls
      .map((c) => (c as unknown as [{ data: { repaidTotal?: number } }])[0])
      .find((arg) => typeof arg.data.repaidTotal === "number");
    expect(settled?.data.repaidTotal).toBe(4_000_000);
  });
});
