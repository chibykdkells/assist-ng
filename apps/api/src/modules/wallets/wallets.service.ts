import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, WalletTransactionType } from "@prisma/client";
import { CreateWalletDto } from "./dto/create-wallet.dto";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class WalletsService {
  constructor(
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService
  ) {}

  async getMine(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId }
    });

    if (!wallet) {
      return {
        wallet: null,
        nextStep: "CREATE_WALLET"
      };
    }

    return {
      wallet: this.toPublicWallet(wallet),
      nextStep: "IDENTITY_VERIFICATION"
    };
  }

  async create(userId: string, dto: CreateWalletDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    const existing = await this.prisma.wallet.findUnique({
      where: { userId }
    });
    if (existing) {
      throw new ConflictException("Wallet already exists for this user.");
    }

    const wallet = await this.prisma.wallet.create({
      data: {
        userId,
        providerWalletReference: `mock-wallet-${userId}`
      }
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName
      }
    });

    await this.prisma.userVerification.upsert({
      where: { userId },
      update: {},
      create: { userId }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "WALLET_CREATED",
      targetType: "Wallet",
      targetId: wallet.id,
      metadata: {
        provider: wallet.provider,
        currency: wallet.currency
      }
    });

    return {
      wallet: this.toPublicWallet(wallet),
      nextStep: "IDENTITY_VERIFICATION"
    };
  }

  /**
   * Mock deposit: simulates funding the wallet from an external bank/card,
   * the missing piece that made balance enforcement impossible before this
   * slice (every flow ran as an unconditional debit/credit with no way to
   * legitimately fund a positive balance first).
   */
  async deposit(userId: string, dto: { amount: number; idempotencyKey: string }) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) {
      throw new NotFoundException("Create a wallet before depositing.");
    }

    const transaction = await this.recordTransaction({
      userId,
      type: "CREDIT",
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      providerReference: `mock-deposit-${dto.idempotencyKey}`,
      metadata: { source: "mock-deposit" }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "WALLET_DEPOSITED",
      targetType: "Wallet",
      targetId: wallet.id,
      metadata: { amount: dto.amount }
    });

    const updatedWallet = await this.prisma.wallet.findUnique({ where: { userId } });

    return {
      wallet: this.toPublicWallet(updatedWallet!),
      transaction: transaction
        ? {
            id: transaction.id,
            type: transaction.type,
            amount: Number(transaction.amount),
            currency: transaction.currency,
            status: transaction.status,
            providerReference: transaction.providerReference,
            createdAt: transaction.createdAt.toISOString()
          }
        : null,
      nextStep: "WALLET_FUNDED"
    };
  }

  /**
   * Mock withdrawal: the counterpart to deposit() — moves funds back out
   * to an external bank/card. Subject to the same balance enforcement as
   * contribution payments (docs/29-slice-20-wallet-balance-enforcement-and-deposit.md):
   * a withdrawal larger than the current balance is rejected with the
   * exact shortfall, rather than allowing the balance to go negative.
   */
  async withdraw(userId: string, dto: { amount: number; idempotencyKey: string }) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) {
      throw new NotFoundException("Create a wallet before withdrawing.");
    }

    const balance = Number(wallet.balanceCached);
    if (balance < dto.amount) {
      throw new BadRequestException(
        `Insufficient wallet balance. You requested NGN ${dto.amount.toLocaleString()} but have NGN ${balance.toLocaleString()}.`
      );
    }

    const transaction = await this.recordTransaction({
      userId,
      type: "DEBIT",
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      providerReference: `mock-withdrawal-${dto.idempotencyKey}`,
      metadata: { source: "mock-withdrawal" }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "WALLET_WITHDRAWN",
      targetType: "Wallet",
      targetId: wallet.id,
      metadata: { amount: dto.amount }
    });

    const updatedWallet = await this.prisma.wallet.findUnique({ where: { userId } });

    return {
      wallet: this.toPublicWallet(updatedWallet!),
      transaction: transaction
        ? {
            id: transaction.id,
            type: transaction.type,
            amount: Number(transaction.amount),
            currency: transaction.currency,
            status: transaction.status,
            providerReference: transaction.providerReference,
            createdAt: transaction.createdAt.toISOString()
          }
        : null,
      nextStep: "WALLET_WITHDRAWN"
    };
  }

  /**
   * Records a WalletTransaction and adjusts balanceCached. This is a dumb
   * ledger writer — it does not check sufficient funds before a DEBIT.
   * Balance enforcement lives at the call sites that need it (pay(),
   * system recovery debit), since CREDIT and admin-driven flows never need
   * it and a blanket check here would be the wrong layer for it.
   */
  async recordTransaction(input: {
    userId: string;
    type: WalletTransactionType;
    amount: number;
    idempotencyKey: string;
    providerReference?: string;
    metadata?: Record<string, unknown>;
  }) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId: input.userId } });
    if (!wallet) {
      return null;
    }

    const existing = await this.prisma.walletTransaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey }
    });
    if (existing) {
      return existing;
    }

    const signedAmount = input.type === "CREDIT" ? input.amount : -input.amount;

    const [transaction] = await this.prisma.$transaction([
      this.prisma.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId: input.userId,
          type: input.type,
          amount: input.amount,
          currency: wallet.currency,
          status: "COMPLETED",
          providerReference: input.providerReference,
          idempotencyKey: input.idempotencyKey,
          metadata: input.metadata as Prisma.InputJsonValue
        }
      }),
      this.prisma.wallet.update({
        where: { id: wallet.id },
        data: { balanceCached: Number(wallet.balanceCached) + signedAmount }
      })
    ]);

    return transaction;
  }

  async getBalance(userId: string) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId } });
    return wallet ? Number(wallet.balanceCached) : null;
  }

  async listTransactions(userId: string, take = 50) {
    const transactions = await this.prisma.walletTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(take, 1), 200)
    });

    return {
      transactions: transactions.map((transaction) => ({
        id: transaction.id,
        type: transaction.type,
        amount: Number(transaction.amount),
        currency: transaction.currency,
        status: transaction.status,
        providerReference: transaction.providerReference,
        createdAt: transaction.createdAt.toISOString()
      }))
    };
  }

  private toPublicWallet(wallet: {
    id: string;
    provider: string;
    providerWalletReference: string;
    status: string;
    balanceCached: unknown;
    currency: string;
  }) {
    return {
      id: wallet.id,
      provider: wallet.provider,
      providerWalletReference: wallet.providerWalletReference,
      status: wallet.status,
      balance: Number(wallet.balanceCached),
      currency: wallet.currency
    };
  }
}
