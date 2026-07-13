import { BadRequestException } from "@nestjs/common";
import { WalletsService } from "./wallets.service";
import type { WalletProviderAdapter } from "./wallet-provider.adapter";

const auditService = {
  record: jest.fn().mockResolvedValue(undefined)
};

const walletProvider: WalletProviderAdapter = {
  provider: "MOCK",
  provisionWallet: jest.fn(async (input) => ({
    provider: "MOCK" as const,
    providerWalletReference: `mock-wallet-${input.userId}`
  })),
  initiateDeposit: jest.fn(async (input) => ({ providerReference: `mock-deposit-${input.idempotencyKey}` })),
  initiateWithdrawal: jest.fn(async (input) => ({ providerReference: `mock-withdrawal-${input.idempotencyKey}` }))
};

function walletRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "wallet-1",
    userId: "user-1",
    provider: "MOCK",
    providerWalletReference: "mock-wallet-user-1",
    status: "ACTIVE",
    balanceCached: 10_000,
    currency: "NGN",
    ...overrides
  };
}

function transactionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "txn-1",
    type: "CREDIT",
    amount: 5_000,
    currency: "NGN",
    status: "COMPLETED",
    providerReference: "ref-1",
    createdAt: new Date("2026-07-05T09:00:00.000Z"),
    ...overrides
  };
}

/**
 * Builds a prisma mock whose $transaction runs the interactive callback
 * against a `tx` mock, mirroring how recordTransaction executes atomically.
 */
function buildPrisma(options: { existingTransaction?: unknown; debitMatches?: boolean } = {}) {
  const tx = {
    walletTransaction: {
      findUnique: jest.fn().mockResolvedValue(options.existingTransaction ?? null),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => transactionRow(data))
    },
    wallet: {
      update: jest.fn().mockResolvedValue(walletRow()),
      updateMany: jest.fn().mockResolvedValue({ count: options.debitMatches === false ? 0 : 1 })
    }
  };
  const prisma = {
    wallet: {
      findUnique: jest.fn().mockResolvedValue(walletRow()),
      update: jest.fn().mockResolvedValue(walletRow())
    },
    walletTransaction: {
      findMany: jest.fn().mockResolvedValue([])
    },
    $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(tx)),
    tx
  };
  return prisma;
}

function buildService(prisma: ReturnType<typeof buildPrisma>) {
  return new WalletsService(
    auditService as never,
    prisma as never,
    walletProvider
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("WalletsService.recordTransaction", () => {
  it("is idempotent: an existing idempotency key returns the prior row and never touches the balance", async () => {
    const existing = transactionRow({ id: "txn-existing" });
    const prisma = buildPrisma({ existingTransaction: existing });
    const service = buildService(prisma);

    const result = await service.recordTransaction({
      userId: "user-1",
      type: "CREDIT",
      amount: 5_000,
      idempotencyKey: "dup-key"
    });

    expect(result).toBe(existing);
    expect(prisma.tx.wallet.update).not.toHaveBeenCalled();
    expect(prisma.tx.wallet.updateMany).not.toHaveBeenCalled();
    expect(prisma.tx.walletTransaction.create).not.toHaveBeenCalled();
  });

  it("credits via an atomic increment, never a read-then-write balance", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.recordTransaction({
      userId: "user-1",
      type: "CREDIT",
      amount: 2_500,
      idempotencyKey: "credit-key"
    });

    expect(prisma.tx.wallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { balanceCached: { increment: 2_500 } }
      })
    );
  });

  it("debits with a negative increment when balance enforcement is off (caller-enforced flows)", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.recordTransaction({
      userId: "user-1",
      type: "DEBIT",
      amount: 1_000,
      idempotencyKey: "debit-key"
    });

    expect(prisma.tx.wallet.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { balanceCached: { increment: -1_000 } }
      })
    );
  });

  it("enforced debit is conditional: the balance check and decrement are one statement", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.recordTransaction({
      userId: "user-1",
      type: "DEBIT",
      amount: 4_000,
      idempotencyKey: "enforced-key",
      enforceBalance: true
    });

    expect(prisma.tx.wallet.updateMany).toHaveBeenCalledWith({
      where: { id: "wallet-1", balanceCached: { gte: 4_000 } },
      data: { balanceCached: { decrement: 4_000 } }
    });
    expect(prisma.tx.walletTransaction.create).toHaveBeenCalled();
  });

  it("enforced debit rejects (and records nothing) when the conditional decrement matches no row", async () => {
    const prisma = buildPrisma({ debitMatches: false });
    const service = buildService(prisma);

    await expect(
      service.recordTransaction({
        userId: "user-1",
        type: "DEBIT",
        amount: 999_999,
        idempotencyKey: "overdraw-key",
        enforceBalance: true
      })
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.tx.walletTransaction.create).not.toHaveBeenCalled();
  });

  it("returns null (no-op) for users without a wallet", async () => {
    const prisma = buildPrisma();
    prisma.wallet.findUnique.mockResolvedValue(null as never);
    const service = buildService(prisma);

    const result = await service.recordTransaction({
      userId: "ghost",
      type: "CREDIT",
      amount: 100,
      idempotencyKey: "ghost-key"
    });

    expect(result).toBeNull();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("WalletsService.withdraw", () => {
  it("rejects a withdrawal above the cached balance with the shortfall message", async () => {
    const prisma = buildPrisma();
    prisma.wallet.findUnique.mockResolvedValue(walletRow({ balanceCached: 500 }) as never);
    const service = buildService(prisma);

    await expect(
      service.withdraw("user-1", { amount: 1_000, idempotencyKey: "withdraw-key" })
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(walletProvider.initiateWithdrawal).not.toHaveBeenCalled();
  });

  it("routes a valid withdrawal through the provider and the enforced debit", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    const result = await service.withdraw("user-1", { amount: 1_000, idempotencyKey: "withdraw-ok" });

    expect(walletProvider.initiateWithdrawal).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 1_000, idempotencyKey: "withdraw-ok" })
    );
    expect(prisma.tx.wallet.updateMany).toHaveBeenCalled();
    expect(result.nextStep).toBe("WALLET_WITHDRAWN");
  });
});

describe("WalletsService.deposit", () => {
  it("records the provider reference from the adapter on the credit", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.deposit("user-1", { amount: 3_000, idempotencyKey: "dep-1" });

    expect(walletProvider.initiateDeposit).toHaveBeenCalled();
    expect(prisma.tx.walletTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ providerReference: "mock-deposit-dep-1", type: "CREDIT" })
      })
    );
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "WALLET_DEPOSITED" })
    );
  });
});
