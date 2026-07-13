import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { TradeCreditService } from "./trade-credit.service";

const assistScoreService = {
  recordEvent: jest.fn().mockResolvedValue(undefined),
  hasEvent: jest.fn().mockResolvedValue(false)
};
const auditService = {
  record: jest.fn().mockResolvedValue(undefined)
};
const businessContext = {
  // Default: the actor IS the business owner (no branch) — matches the
  // pre-branch behaviour the existing assertions expect.
  resolveOwnerScope: jest.fn(async (userId: string) => ({ ownerId: userId, branchId: null })),
  resolve: jest.fn(async (userId: string) => ({
    ownerId: userId,
    isOwner: true,
    branchId: null,
    staffRole: null,
    visibleBranchIds: []
  }))
};
const customersService = {
  recordTouchpoint: jest.fn().mockResolvedValue(null)
};
const notificationsService = {
  create: jest.fn().mockResolvedValue(undefined),
  sendWhatsAppMessage: jest.fn().mockResolvedValue(undefined)
};
const walletsService = {
  recordTransaction: jest.fn().mockResolvedValue(null),
  getBalance: jest.fn().mockResolvedValue(0)
};

const FUTURE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

function supplierRow() {
  return {
    firstName: "Nkechi",
    lastName: "Okafor",
    businessProfile: { businessName: "Mama Nkechi Provisions", verifiedAt: new Date() }
  };
}

function agreementRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "agreement-1",
    supplierId: "supplier-1",
    buyerId: "buyer-1",
    goodsDescription: "Rice - 5 bags",
    creditAmount: 60_000,
    repaidTotal: 0,
    dueAt: FUTURE,
    status: "ACTIVE",
    proposedAt: new Date("2026-07-01T09:00:00.000Z"),
    respondedAt: null,
    completedAt: null,
    defaultedAt: null,
    reminderSentAt: null,
    buyerPhone: "+2348031234567",
    buyerWhatsappOptIn: false,
    whatsappInviteSentAt: null,
    createdAt: new Date("2026-07-01T09:00:00.000Z"),
    ...overrides
  };
}

function buildPrisma(overrides: Record<string, unknown> = {}) {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "invited-1",
        firstName: data.firstName,
        lastName: data.lastName,
        isPlaceholder: true
      }))
    },
    tradeCreditAgreement: {
      findUnique: jest.fn().mockResolvedValue(agreementRow()),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => agreementRow(data)),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => agreementRow(data))
    },
    tradeCreditRepayment: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: "repayment-1" })
    },
    ...overrides
  };
}

function buildService(prisma: ReturnType<typeof buildPrisma>) {
  return new TradeCreditService(
    assistScoreService as never,
    auditService as never,
    businessContext as never,
    customersService as never,
    notificationsService as never,
    prisma as never,
    walletsService as never
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("TradeCreditService.propose", () => {
  it("rejects an unknown buyer with no phone number (nothing to invite them through)", async () => {
    const prisma = buildPrisma();
    prisma.user.findUnique.mockResolvedValueOnce(null as never); // buyer by email
    const service = buildService(prisma);

    await expect(
      service.propose("supplier-1", {
        buyerEmail: "stranger@test.ng",
        goodsDescription: "Cement - 10 bags",
        creditAmount: 50_000,
        dueAt: FUTURE.toISOString()
      })
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.tradeCreditAgreement.create).not.toHaveBeenCalled();
  });

  it("creates an invited placeholder buyer without pretending WhatsApp was sent when the debtor is not on Assist", async () => {
    const prisma = buildPrisma();
    prisma.user.findUnique
      .mockResolvedValueOnce(null as never) // by email
      .mockResolvedValueOnce(null as never) // by phone
      .mockResolvedValueOnce({
        firstName: "Nkechi",
        lastName: "Okafor",
        businessProfile: { businessName: "Okafor Stores" }
      } as never); // supplier for generated agreement document
    const service = buildService(prisma);

    await service.propose("supplier-1", {
      buyerEmail: "ada@test.ng",
      buyerName: "Ada Obi",
      buyerPhone: "+2348031234567",
      goodsDescription: "Cement - 10 bags",
      creditAmount: 50_000,
      dueAt: FUTURE.toISOString()
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "ada@test.ng",
          firstName: "Ada",
          lastName: "Obi",
          isPlaceholder: true,
          passwordHash: expect.stringMatching(/^invited-/)
        })
      })
    );
    expect(prisma.tradeCreditAgreement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          agreementDocumentBody: expect.stringContaining("Okafor Stores"),
          agreementDocumentHash: expect.stringMatching(/^[a-f0-9]{64}$/),
          agreementDocumentTitle: "Trade Credit Agreement",
          agreementType: "GOODS",
          governingLawCountry: "NG"
        })
      })
    );
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "invited-1",
        metadata: { agreementId: "agreement-1" }
      })
    );
    expect(notificationsService.sendWhatsAppMessage).not.toHaveBeenCalled();
    // Every issued credit grows the supplier's customer book.
    expect(customersService.recordTouchpoint).toHaveBeenCalledWith(
      "supplier-1",
      expect.objectContaining({ name: "Ada Obi", source: "TRADE_CREDIT" }),
      null
    );
  });

  it("rejects self-agreements", async () => {
    const prisma = buildPrisma();
    prisma.user.findUnique.mockResolvedValueOnce({ id: "supplier-1", firstName: "N", lastName: "O", isPlaceholder: false } as never);
    const service = buildService(prisma);

    await expect(
      service.propose("supplier-1", {
        buyerEmail: "self@test.ng",
        goodsDescription: "Anything at all",
        creditAmount: 10_000,
        dueAt: FUTURE.toISOString()
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects due dates in the past", async () => {
    const prisma = buildPrisma();
    prisma.user.findUnique.mockResolvedValueOnce({ id: "buyer-1", firstName: "A", lastName: "B", isPlaceholder: false } as never);
    const service = buildService(prisma);

    await expect(
      service.propose("supplier-1", {
        buyerEmail: "buyer@test.ng",
        goodsDescription: "Anything at all",
        creditAmount: 10_000,
        dueAt: "2020-01-01T00:00:00.000Z"
      })
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe("TradeCreditService.recordOfflineRepayment", () => {
  it("only the supplier can record a received payment", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(
      service.recordOfflineRepayment("agreement-1", "someone-else", { amount: 1_000, idempotencyKey: "k-1" })
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects amounts above the outstanding balance", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(
      service.recordOfflineRepayment("agreement-1", "supplier-1", { amount: 70_000, idempotencyKey: "k-2" })
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.tradeCreditRepayment.create).not.toHaveBeenCalled();
  });

  it("is idempotent: a repeated key changes nothing", async () => {
    const prisma = buildPrisma();
    prisma.tradeCreditRepayment.findUnique.mockResolvedValue({ id: "repayment-existing" } as never);
    const service = buildService(prisma);

    const result = await service.recordOfflineRepayment("agreement-1", "supplier-1", {
      amount: 10_000,
      idempotencyKey: "dup"
    });

    expect(result.nextStep).toBe("REPAYMENT_RECORDED");
    expect(prisma.tradeCreditRepayment.create).not.toHaveBeenCalled();
    expect(prisma.tradeCreditAgreement.update).not.toHaveBeenCalled();
  });

  it("payment on a PROPOSED agreement activates it — paying is acceptance", async () => {
    const prisma = buildPrisma();
    prisma.tradeCreditAgreement.findUnique.mockResolvedValue(agreementRow({ status: "PROPOSED" }) as never);
    const service = buildService(prisma);

    await service.recordOfflineRepayment("agreement-1", "supplier-1", { amount: 10_000, idempotencyKey: "k-3" });

    expect(prisma.tradeCreditAgreement.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "ACTIVE", repaidTotal: 10_000 })
      })
    );
    // The buyer always sees what was recorded against them.
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "buyer-1" })
    );
  });

  it("full repayment completes the agreement and awards the buyer trust points", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    const result = await service.recordOfflineRepayment("agreement-1", "supplier-1", {
      amount: 60_000,
      idempotencyKey: "k-4"
    });

    expect(result.nextStep).toBe("AGREEMENT_COMPLETED");
    expect(prisma.tradeCreditAgreement.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "COMPLETED" })
      })
    );
    expect(assistScoreService.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "buyer-1", eventType: "ON_TIME_PAYMENT", points: 5 })
    );
  });

  it("rejects recording on closed agreements", async () => {
    const prisma = buildPrisma();
    prisma.tradeCreditAgreement.findUnique.mockResolvedValue(agreementRow({ status: "COMPLETED" }) as never);
    const service = buildService(prisma);

    await expect(
      service.recordOfflineRepayment("agreement-1", "supplier-1", { amount: 1_000, idempotencyKey: "k-5" })
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe("TradeCreditService.logManualReminder", () => {
  it("only the supplier can log reminders", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(service.logManualReminder("agreement-1", "someone-else")).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });

  it("stamps reminderSentAt, notifies the buyer, and audits the nudge", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.logManualReminder("agreement-1", "supplier-1");

    expect(prisma.tradeCreditAgreement.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ reminderSentAt: expect.any(Date) })
      })
    );
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "buyer-1", title: "Payment reminder" })
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "TRADE_CREDIT_REMINDER_SENT" })
    );
  });

  it("rejects reminders on closed agreements", async () => {
    const prisma = buildPrisma();
    prisma.tradeCreditAgreement.findUnique.mockResolvedValue(agreementRow({ status: "CANCELLED" }) as never);
    const service = buildService(prisma);

    await expect(service.logManualReminder("agreement-1", "supplier-1")).rejects.toBeInstanceOf(
      BadRequestException
    );
  });
});
