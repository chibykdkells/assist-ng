import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, WalletTransactionType } from "@prisma/client";
import { CreateWalletDto } from "./dto/create-wallet.dto";
import { WALLET_PROVIDER_ADAPTER, type WalletProviderAdapter } from "./wallet-provider.adapter";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

/**
 * Wallet-history label for a payment on a non-lending agreement. `received` is
 * true for the party owed (landlord/seller/employer) and false for the payer
 * (tenant/buyer/employee), so the same transfer reads correctly on both sides.
 */
function agreementPaymentLabel(agreementType: string, received: boolean): string {
  switch (agreementType) {
    case "RENT":
      return received ? "Rent received" : "Rent payment";
    case "INSTALLMENT":
      return received ? "Installment received" : "Installment payment";
    case "SALARY_ADVANCE":
      return received ? "Salary advance repaid" : "Salary advance repayment";
    case "SERVICE":
      return received ? "Service payment received" : "Service payment";
    default:
      return received ? "Agreement payment received" : "Agreement payment";
  }
}

@Injectable()
export class WalletsService {
  constructor(
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService,
    @Inject(WALLET_PROVIDER_ADAPTER)
    private readonly walletProvider: WalletProviderAdapter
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

    const provisioned = await this.walletProvider.provisionWallet({
      userId,
      email: user.email,
      phone: user.phone,
      firstName: dto.firstName,
      lastName: dto.lastName
    });

    const wallet = await this.prisma.wallet.create({
      data: {
        userId,
        provider: provisioned.provider,
        providerWalletReference: provisioned.providerWalletReference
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

    const { providerReference } = await this.walletProvider.initiateDeposit({
      userId,
      providerWalletReference: wallet.providerWalletReference,
      amount: dto.amount,
      currency: wallet.currency,
      idempotencyKey: dto.idempotencyKey
    });

    const transaction = await this.recordTransaction({
      userId,
      type: "CREDIT",
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      providerReference,
      metadata: { source: "deposit", provider: this.walletProvider.provider }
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
            ...this.toPublicTransaction(transaction)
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

    // NOTE for real rails (Fintapay): a live adapter must not move money in
    // initiateWithdrawal — it should stage/quote the transfer here, and only
    // execute after the enforced ledger debit below succeeds (compensating
    // by re-crediting if the provider transfer ultimately fails).
    const { providerReference } = await this.walletProvider.initiateWithdrawal({
      userId,
      providerWalletReference: wallet.providerWalletReference,
      amount: dto.amount,
      currency: wallet.currency,
      idempotencyKey: dto.idempotencyKey
    });

    const transaction = await this.recordTransaction({
      userId,
      type: "DEBIT",
      amount: dto.amount,
      idempotencyKey: dto.idempotencyKey,
      providerReference,
      metadata: { source: "withdrawal", provider: this.walletProvider.provider },
      enforceBalance: true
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
            ...this.toPublicTransaction(transaction)
          }
        : null,
      nextStep: "WALLET_WITHDRAWN"
    };
  }

  /**
   * Credits a wallet from a provider-initiated deposit (a customer paid into
   * their Fintapay virtual account; the provider notifies us by webhook).
   * The webhook event id is the idempotency key, so a redelivered webhook
   * credits the balance exactly once. Returns null for an unknown wallet
   * reference so the caller can ack-and-ignore rather than fail the webhook.
   */
  async applyProviderDeposit(input: {
    providerWalletReference: string;
    amount: number;
    eventId: string;
    providerReference?: string;
  }) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { providerWalletReference: input.providerWalletReference }
    });
    if (!wallet) {
      return null;
    }
    return this.recordTransaction({
      userId: wallet.userId,
      type: "CREDIT",
      amount: input.amount,
      idempotencyKey: `webhook-deposit-${input.eventId}`,
      providerReference: input.providerReference,
      metadata: { source: "provider-webhook-deposit", providerWalletReference: input.providerWalletReference }
    });
  }

  /**
   * Records a WalletTransaction and adjusts balanceCached atomically.
   * By default it does not check sufficient funds before a DEBIT —
   * balance enforcement lives at the call sites that need it (pay(),
   * system recovery debit), since CREDIT and admin-driven flows never need
   * it. Pass `enforceBalance: true` to make the debit conditional: the
   * balance check and the decrement then execute as one statement, so two
   * concurrent debits cannot both spend the same funds.
   */
  async recordTransaction(input: {
    userId: string;
    type: WalletTransactionType;
    amount: number;
    idempotencyKey: string;
    providerReference?: string;
    metadata?: Record<string, unknown>;
    enforceBalance?: boolean;
  }) {
    const wallet = await this.prisma.wallet.findUnique({ where: { userId: input.userId } });
    if (!wallet) {
      return null;
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.walletTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey }
      });
      if (existing) {
        return existing;
      }

      if (input.type === "DEBIT" && input.enforceBalance) {
        const debited = await tx.wallet.updateMany({
          where: { id: wallet.id, balanceCached: { gte: input.amount } },
          data: { balanceCached: { decrement: input.amount } }
        });
        if (debited.count === 0) {
          throw new BadRequestException("Insufficient wallet balance.");
        }
      } else {
        const signedAmount = input.type === "CREDIT" ? input.amount : -input.amount;
        await tx.wallet.update({
          where: { id: wallet.id },
          data: { balanceCached: { increment: signedAmount } }
        });
      }

      return tx.walletTransaction.create({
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
      });
    });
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
      transactions: transactions.map((transaction) => this.toPublicTransaction(transaction))
    };
  }

  private toPublicTransaction(transaction: {
    id: string;
    type: "DEBIT" | "CREDIT";
    amount: unknown;
    currency: string;
    status: "PENDING" | "COMPLETED" | "FAILED";
    providerReference: string | null;
    metadata?: unknown;
    createdAt: Date;
  }) {
    const { category, label } = this.classifyTransaction(transaction);
    return {
      id: transaction.id,
      type: transaction.type,
      category,
      label,
      amount: Number(transaction.amount),
      currency: transaction.currency,
      status: transaction.status,
      providerReference: transaction.providerReference,
      createdAt: transaction.createdAt.toISOString()
    };
  }

  private classifyTransaction(transaction: {
    type: "DEBIT" | "CREDIT";
    providerReference: string | null;
    metadata?: unknown;
  }) {
    const metadata =
      transaction.metadata && typeof transaction.metadata === "object" && !Array.isArray(transaction.metadata)
        ? (transaction.metadata as Record<string, unknown>)
        : {};
    const reference = transaction.providerReference ?? "";
    const source = String(metadata.source ?? "");
    const kind = String(metadata.kind ?? "");
    const role = String(metadata.role ?? "");

    if (source.includes("deposit") || reference.startsWith("mock-deposit")) {
      return { category: "DEPOSIT" as const, label: "Wallet funding" };
    }
    if (source === "withdrawal" || reference.startsWith("mock-withdrawal")) {
      return { category: "WITHDRAWAL" as const, label: "Withdrawal" };
    }
    if (metadata.recoveryAttemptId || reference.startsWith("mock-recovery")) {
      return { category: "CONTRIBUTION_RECOVERY" as const, label: "Contribution recovery debit" };
    }
    if (metadata.payoutId || reference.startsWith("mock-payout")) {
      return { category: "CONTRIBUTION_PAYOUT" as const, label: "Contribution payout" };
    }
    if (metadata.contributionPaymentId || (metadata.cycleId && metadata.groupId && transaction.type === "DEBIT")) {
      return { category: "CONTRIBUTION" as const, label: "Contribution payment" };
    }
    if (reference.startsWith("p2p-loan") && kind === "DISBURSEMENT") {
      // Only lending disburses on acceptance, so no per-type split needed here.
      return {
        category: "LENDING_DISBURSEMENT" as const,
        label: role === "BORROWER" ? "Loan received" : "Lending disbursement"
      };
    }
    if (reference.startsWith("p2p-loan") && kind === "REPAYMENT") {
      const agreementType = String(metadata.agreementType ?? "LENDING");
      // Older repayments (before agreementType was recorded) were all loans.
      if (agreementType === "LENDING") {
        return {
          category: "LENDING_PAYBACK" as const,
          label: role === "LENDER" ? "Lending payback received" : "Lending payback"
        };
      }
      const received = role === "LENDER";
      const label = agreementPaymentLabel(agreementType, received);
      return { category: "AGREEMENT_PAYMENT" as const, label };
    }
    if (reference.startsWith("trade-credit") && kind === "REPAYMENT") {
      return {
        category: "TRADE_CREDIT_PAYBACK" as const,
        label: role === "SUPPLIER" ? "Trade credit payment received" : "Trade credit payback"
      };
    }
    return transaction.type === "CREDIT"
      ? { category: "CREDIT" as const, label: "Credit" }
      : { category: "DEBIT" as const, label: "Debit" };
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
