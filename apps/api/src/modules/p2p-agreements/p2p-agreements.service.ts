import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { P2PAgreementStatus, Prisma } from "@prisma/client";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { CreateP2PAgreementDto } from "./dto/create-p2p-agreement.dto";
import { MakeP2PRepaymentDto } from "./dto/make-p2p-repayment.dto";
import { RespondP2PAgreementDto } from "./dto/respond-p2p-agreement.dto";

/**
 * First slice of the "Peer-to-Peer Financial Agreements" roadmap use case
 * (docs/21-roadmap-future-use-cases.md). Assist NG never holds or lends
 * money itself — disbursement and repayment are both just wallet
 * transfers between the lender's and borrower's own wallets, using the
 * same WalletsService#recordTransaction() ledger writer the rest of the
 * platform uses. MVP scope: lump-sum principal + interest repayable by
 * one due date, not an installment schedule.
 *
 * Completing or defaulting on an agreement feeds the borrower's Assist
 * Score (AssistScoreEvent has nullable groupId/cycleId specifically so it
 * can represent non-group trust signals like this one) — this is the
 * actual "trust infrastructure" payoff the roadmap describes, not just a
 * wallet-transfer wrapper. The lender's score is untouched: choosing to
 * lend and being repaid isn't a signal about the lender's own
 * reliability the way repaying a debt is for the borrower.
 */
@Injectable()
export class P2PAgreementsService {
  constructor(
    private readonly assistScoreService: AssistScoreService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService,
    private readonly walletsService: WalletsService
  ) {}

  async propose(lenderId: string, dto: CreateP2PAgreementDto) {
    const [lender, borrower] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: lenderId }, select: { firstName: true, lastName: true } }),
      this.prisma.user.findUnique({
        where: { email: dto.borrowerEmail.toLowerCase() },
        select: { id: true, firstName: true, lastName: true }
      })
    ]);
    if (!borrower) {
      throw new NotFoundException("Borrower not found.");
    }
    if (borrower.id === lenderId) {
      throw new BadRequestException("You cannot propose an agreement with yourself.");
    }

    const dueAt = new Date(dto.dueAt);
    if (dueAt.getTime() <= Date.now()) {
      throw new BadRequestException("Due date must be in the future.");
    }

    const interestAmount = dto.interestAmount ?? 0;
    const totalRepayable = dto.principalAmount + interestAmount;
    const borrowerWhatsappOptIn = Boolean(dto.borrowerPhone && dto.borrowerWhatsappOptIn);

    const agreement = await this.prisma.p2PAgreement.create({
      data: {
        lenderId,
        borrowerId: borrower.id,
        principalAmount: dto.principalAmount,
        interestAmount,
        totalRepayable,
        purpose: dto.purpose,
        dueAt,
        borrowerPhone: dto.borrowerPhone,
        borrowerWhatsappOptIn
      }
    });

    await this.auditService.record({
      actorUserId: lenderId,
      action: "P2P_AGREEMENT_PROPOSED",
      targetType: "P2PAgreement",
      targetId: agreement.id,
      metadata: { borrowerId: borrower.id, principalAmount: dto.principalAmount, totalRepayable }
    });

    await this.notificationsService.create({
      userId: borrower.id,
      type: "SYSTEM",
      title: "New loan agreement proposed",
      body: `You've been offered a loan of NGN ${dto.principalAmount.toLocaleString()}, repayable as NGN ${totalRepayable.toLocaleString()} by ${dueAt.toLocaleDateString()}.`,
      metadata: { agreementId: agreement.id }
    });

    let finalAgreement = agreement;
    if (borrowerWhatsappOptIn && lender) {
      const lenderName = `${lender.firstName} ${lender.lastName}`;
      const link = `https://assist.ng/agreements/${agreement.id}`;
      await this.notificationsService.sendWhatsAppMessage({
        userId: borrower.id,
        title: "Loan agreement invitation",
        body: `Dear ${borrower.firstName}, ${lenderName} is inviting you to sign a loan agreement on Assist NG for the sum of NGN ${dto.principalAmount.toLocaleString()}. Click the link below to get started, or ignore if you didn't have this conversation with ${lenderName}.\n${link}`,
        metadata: { agreementId: agreement.id }
      });
      finalAgreement = await this.prisma.p2PAgreement.update({
        where: { id: agreement.id },
        data: { whatsappInviteSentAt: new Date() }
      });
    }

    return {
      agreement: this.toPublicAgreement(finalAgreement),
      nextStep: "AWAIT_BORROWER_RESPONSE"
    };
  }

  async respond(agreementId: string, borrowerId: string, dto: RespondP2PAgreementDto) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.borrowerId !== borrowerId) {
      throw new ForbiddenException("Only the borrower can respond to this agreement.");
    }
    if (agreement.status !== "PROPOSED") {
      throw new ConflictException("This agreement is no longer awaiting a response.");
    }

    if (dto.status === "DECLINED") {
      const updated = await this.prisma.p2PAgreement.update({
        where: { id: agreementId },
        data: { status: "DECLINED", respondedAt: new Date() }
      });

      await this.auditService.record({
        actorUserId: borrowerId,
        action: "P2P_AGREEMENT_DECLINED",
        targetType: "P2PAgreement",
        targetId: agreementId,
        metadata: {}
      });

      await this.notificationsService.create({
        userId: agreement.lenderId,
        type: "SYSTEM",
        title: "Loan agreement declined",
        body: "The borrower declined your loan agreement.",
        metadata: { agreementId }
      });

      return { agreement: this.toPublicAgreement(updated), nextStep: "AGREEMENT_DECLINED" };
    }

    const lenderBalance = await this.walletsService.getBalance(agreement.lenderId);
    if (lenderBalance === null) {
      throw new BadRequestException("The lender does not have a wallet.");
    }
    const principalAmount = Number(agreement.principalAmount);
    if (lenderBalance < principalAmount) {
      throw new BadRequestException(
        `The lender has insufficient wallet balance to disburse this agreement. They have NGN ${lenderBalance.toLocaleString()} but need NGN ${principalAmount.toLocaleString()}.`
      );
    }

    await this.walletsService.recordTransaction({
      userId: agreement.lenderId,
      type: "DEBIT",
      amount: principalAmount,
      idempotencyKey: `p2p-disburse-debit-${agreementId}`,
      providerReference: `p2p-loan-${agreementId}`,
      metadata: { agreementId, role: "LENDER", kind: "DISBURSEMENT" }
    });
    const credit = await this.walletsService.recordTransaction({
      userId: agreement.borrowerId,
      type: "CREDIT",
      amount: principalAmount,
      idempotencyKey: `p2p-disburse-credit-${agreementId}`,
      providerReference: `p2p-loan-${agreementId}`,
      metadata: { agreementId, role: "BORROWER", kind: "DISBURSEMENT" }
    });

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreementId },
      data: { status: "ACTIVE", respondedAt: new Date(), disbursementTransactionId: credit?.id }
    });

    await this.auditService.record({
      actorUserId: borrowerId,
      action: "P2P_AGREEMENT_ACCEPTED",
      targetType: "P2PAgreement",
      targetId: agreementId,
      metadata: { principalAmount }
    });

    await this.notificationsService.create({
      userId: agreement.lenderId,
      type: "SYSTEM",
      title: "Loan agreement accepted",
      body: `The borrower accepted your agreement. NGN ${principalAmount.toLocaleString()} has been disbursed from your wallet.`,
      metadata: { agreementId }
    });

    return { agreement: this.toPublicAgreement(updated), nextStep: "AGREEMENT_ACTIVE" };
  }

  async cancel(agreementId: string, lenderId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.lenderId !== lenderId) {
      throw new ForbiddenException("Only the lender can cancel this agreement.");
    }
    if (agreement.status !== "PROPOSED") {
      throw new ConflictException("Only a proposal still awaiting response can be cancelled.");
    }

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreementId },
      data: { status: "CANCELLED", respondedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: lenderId,
      action: "P2P_AGREEMENT_CANCELLED",
      targetType: "P2PAgreement",
      targetId: agreementId,
      metadata: {}
    });

    return { agreement: this.toPublicAgreement(updated), nextStep: "AGREEMENT_CANCELLED" };
  }

  async repay(agreementId: string, borrowerId: string, dto: MakeP2PRepaymentDto) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.borrowerId !== borrowerId) {
      throw new ForbiddenException("Only the borrower can repay this agreement.");
    }
    if (agreement.status !== "ACTIVE") {
      throw new ConflictException("This agreement is not active.");
    }

    const outstanding = Number(agreement.totalRepayable) - Number(agreement.repaidTotal);
    if (dto.amount > outstanding) {
      throw new BadRequestException(
        `Repayment amount exceeds the outstanding balance of NGN ${outstanding.toLocaleString()}.`
      );
    }

    const borrowerBalance = await this.walletsService.getBalance(borrowerId);
    if (borrowerBalance === null || borrowerBalance < dto.amount) {
      throw new BadRequestException(
        `Insufficient wallet balance. You requested to repay NGN ${dto.amount.toLocaleString()} but have NGN ${(borrowerBalance ?? 0).toLocaleString()}.`
      );
    }

    await this.walletsService.recordTransaction({
      userId: borrowerId,
      type: "DEBIT",
      amount: dto.amount,
      idempotencyKey: `p2p-repay-debit-${dto.idempotencyKey}`,
      providerReference: `p2p-loan-${agreementId}`,
      metadata: { agreementId, role: "BORROWER", kind: "REPAYMENT" }
    });
    const credit = await this.walletsService.recordTransaction({
      userId: agreement.lenderId,
      type: "CREDIT",
      amount: dto.amount,
      idempotencyKey: `p2p-repay-credit-${dto.idempotencyKey}`,
      providerReference: `p2p-loan-${agreementId}`,
      metadata: { agreementId, role: "LENDER", kind: "REPAYMENT" }
    });

    await this.prisma.p2PRepayment.create({
      data: {
        agreementId,
        amount: dto.amount,
        walletTransactionId: credit?.id,
        idempotencyKey: dto.idempotencyKey
      }
    });

    const nextRepaidTotal = Number(agreement.repaidTotal) + dto.amount;
    const isFullyRepaid = nextRepaidTotal >= Number(agreement.totalRepayable);

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreementId },
      data: {
        repaidTotal: nextRepaidTotal,
        ...(isFullyRepaid ? { status: "COMPLETED", completedAt: new Date() } : {})
      }
    });

    await this.auditService.record({
      actorUserId: borrowerId,
      action: "P2P_REPAYMENT_MADE",
      targetType: "P2PAgreement",
      targetId: agreementId,
      metadata: { amount: dto.amount, repaidTotal: nextRepaidTotal }
    });

    if (isFullyRepaid) {
      await this.auditService.record({
        actorUserId: borrowerId,
        action: "P2P_AGREEMENT_COMPLETED",
        targetType: "P2PAgreement",
        targetId: agreementId,
        metadata: {}
      });

      const repaidOnTime = agreement.dueAt.getTime() >= Date.now();
      await this.assistScoreService.recordEvent({
        userId: borrowerId,
        eventType: "ON_TIME_PAYMENT",
        points: repaidOnTime ? 5 : 2,
        metadata: { agreementId, kind: "P2P_LOAN_REPAID", repaidOnTime, totalRepayable: Number(agreement.totalRepayable) }
      });
    }

    await this.notificationsService.create({
      userId: agreement.lenderId,
      type: "SYSTEM",
      title: isFullyRepaid ? "Loan fully repaid" : "Loan repayment received",
      body: `NGN ${dto.amount.toLocaleString()} repaid${isFullyRepaid ? " — the agreement is now fully settled." : "."}`,
      metadata: { agreementId }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: isFullyRepaid ? "AGREEMENT_COMPLETED" : "REPAYMENT_RECORDED"
    };
  }

  /** Manual evaluation trigger, mirroring CyclesService's evaluate() pattern. */
  async evaluate(agreementId: string, requesterId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.lenderId !== requesterId && agreement.borrowerId !== requesterId) {
      throw new ForbiddenException("You are not a party to this agreement.");
    }
    if (agreement.status !== "ACTIVE") {
      return { agreement: this.toPublicAgreement(agreement) };
    }
    if (agreement.dueAt.getTime() > Date.now()) {
      return { agreement: this.toPublicAgreement(agreement) };
    }

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreementId },
      data: { status: "DEFAULTED", defaultedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: requesterId,
      action: "P2P_AGREEMENT_DEFAULTED",
      targetType: "P2PAgreement",
      targetId: agreementId,
      metadata: { outstanding: Number(agreement.totalRepayable) - Number(agreement.repaidTotal) }
    });

    await this.assistScoreService.recordEvent({
      userId: agreement.borrowerId,
      eventType: "DEFAULT",
      points: -20,
      metadata: {
        agreementId,
        kind: "P2P_LOAN_DEFAULTED",
        outstanding: Number(agreement.totalRepayable) - Number(agreement.repaidTotal)
      }
    });

    await Promise.all(
      [agreement.lenderId, agreement.borrowerId].map((userId) =>
        this.notificationsService.create({
          userId,
          type: "SYSTEM",
          title: "Loan agreement defaulted",
          body: "This agreement passed its due date without being fully repaid and is now marked as defaulted.",
          metadata: { agreementId }
        })
      )
    );

    return { agreement: this.toPublicAgreement(updated) };
  }

  /**
   * Manual batch trigger (mirrors NotificationsService's
   * processDeliveries() pattern, since there's no cron infrastructure in
   * this codebase) — notifies the borrower (and lender) of every ACTIVE
   * agreement due within the next 48 hours that hasn't been reminded yet.
   * reminderSentAt makes this idempotent: re-running it never double-sends.
   */
  async sendDueReminders() {
    const REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000;
    const now = new Date();

    const dueSoon = await this.prisma.p2PAgreement.findMany({
      where: {
        status: "ACTIVE",
        reminderSentAt: null,
        dueAt: { gte: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) }
      }
    });

    for (const agreement of dueSoon) {
      const outstanding = Number(agreement.totalRepayable) - Number(agreement.repaidTotal);
      await this.notificationsService.create({
        userId: agreement.borrowerId,
        type: "SYSTEM",
        title: "Loan repayment due soon",
        body: `NGN ${outstanding.toLocaleString()} is due by ${agreement.dueAt.toLocaleDateString()}.`,
        metadata: { agreementId: agreement.id }
      });
      await this.notificationsService.create({
        userId: agreement.lenderId,
        type: "SYSTEM",
        title: "Loan repayment due soon",
        body: `Your borrower's NGN ${outstanding.toLocaleString()} repayment is due by ${agreement.dueAt.toLocaleDateString()}.`,
        metadata: { agreementId: agreement.id }
      });
      await this.prisma.p2PAgreement.update({
        where: { id: agreement.id },
        data: { reminderSentAt: now }
      });
    }

    return { remindersSent: dueSoon.length };
  }

  /**
   * Platform-admin oversight: every agreement with both parties' names,
   * plus aggregate exposure metrics (active principal outstanding,
   * defaulted count/amount). Mirrors CooperativesService's
   * listAllForOversight() pattern from Slice 30 — admins otherwise have
   * no visibility into platform-wide lending risk at all.
   */
  async listAllForOversight(filters: { status?: string } = {}) {
    const validStatuses: P2PAgreementStatus[] = ["PROPOSED", "ACTIVE", "DECLINED", "CANCELLED", "COMPLETED", "DEFAULTED"];
    const status = validStatuses.find((value) => value === filters.status);
    const where: Prisma.P2PAgreementWhereInput = status ? { status } : {};

    const agreements = await this.prisma.p2PAgreement.findMany({
      where,
      include: {
        lender: { select: { firstName: true, lastName: true, email: true } },
        borrower: { select: { firstName: true, lastName: true, email: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });

    const [activeExposure, defaultedExposure] = await Promise.all([
      this.prisma.p2PAgreement.aggregate({
        where: { status: "ACTIVE" },
        _sum: { totalRepayable: true, repaidTotal: true },
        _count: { _all: true }
      }),
      this.prisma.p2PAgreement.aggregate({
        where: { status: "DEFAULTED" },
        _sum: { totalRepayable: true, repaidTotal: true },
        _count: { _all: true }
      })
    ]);

    return {
      agreements: agreements.map((agreement) => ({
        ...this.toPublicAgreement(agreement),
        lenderName: `${agreement.lender.firstName} ${agreement.lender.lastName}`,
        lenderEmail: agreement.lender.email,
        borrowerName: `${agreement.borrower.firstName} ${agreement.borrower.lastName}`,
        borrowerEmail: agreement.borrower.email
      })),
      summary: {
        activeCount: activeExposure._count._all,
        activeOutstanding: Number(activeExposure._sum.totalRepayable ?? 0) - Number(activeExposure._sum.repaidTotal ?? 0),
        defaultedCount: defaultedExposure._count._all,
        defaultedOutstanding:
          Number(defaultedExposure._sum.totalRepayable ?? 0) - Number(defaultedExposure._sum.repaidTotal ?? 0)
      }
    };
  }

  async listMine(userId: string) {
    const agreements = await this.prisma.p2PAgreement.findMany({
      where: { OR: [{ lenderId: userId }, { borrowerId: userId }] },
      orderBy: { createdAt: "desc" }
    });

    return { agreements: agreements.map((agreement) => this.toPublicAgreement(agreement)) };
  }

  async detail(agreementId: string, userId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.lenderId !== userId && agreement.borrowerId !== userId) {
      throw new ForbiddenException("You are not a party to this agreement.");
    }

    const [lender, borrower, repayments] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: agreement.lenderId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.user.findUnique({ where: { id: agreement.borrowerId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.p2PRepayment.findMany({ where: { agreementId }, orderBy: { paidAt: "desc" } })
    ]);

    return {
      agreement: this.toPublicAgreement(agreement),
      lenderName: lender ? `${lender.firstName} ${lender.lastName}` : agreement.lenderId,
      lenderEmail: lender?.email ?? null,
      borrowerName: borrower ? `${borrower.firstName} ${borrower.lastName}` : agreement.borrowerId,
      borrowerEmail: borrower?.email ?? null,
      repayments: repayments.map((repayment) => ({
        id: repayment.id,
        amount: Number(repayment.amount),
        paidAt: repayment.paidAt.toISOString()
      }))
    };
  }

  private async getAgreementOrThrow(agreementId: string) {
    const agreement = await this.prisma.p2PAgreement.findUnique({ where: { id: agreementId } });
    if (!agreement) {
      throw new NotFoundException("Agreement not found.");
    }
    return agreement;
  }

  private toPublicAgreement(agreement: {
    id: string;
    lenderId: string;
    borrowerId: string;
    principalAmount: unknown;
    interestAmount: unknown;
    totalRepayable: unknown;
    repaidTotal: unknown;
    purpose: string | null;
    dueAt: Date;
    status: string;
    proposedAt: Date;
    respondedAt: Date | null;
    completedAt: Date | null;
    defaultedAt: Date | null;
    reminderSentAt: Date | null;
    borrowerPhone: string | null;
    borrowerWhatsappOptIn: boolean;
    whatsappInviteSentAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: agreement.id,
      lenderId: agreement.lenderId,
      borrowerId: agreement.borrowerId,
      principalAmount: Number(agreement.principalAmount),
      interestAmount: Number(agreement.interestAmount),
      totalRepayable: Number(agreement.totalRepayable),
      repaidTotal: Number(agreement.repaidTotal),
      outstanding: Number(agreement.totalRepayable) - Number(agreement.repaidTotal),
      purpose: agreement.purpose,
      dueAt: agreement.dueAt.toISOString(),
      status: agreement.status,
      proposedAt: agreement.proposedAt.toISOString(),
      respondedAt: agreement.respondedAt?.toISOString() ?? null,
      completedAt: agreement.completedAt?.toISOString() ?? null,
      defaultedAt: agreement.defaultedAt?.toISOString() ?? null,
      reminderSentAt: agreement.reminderSentAt?.toISOString() ?? null,
      borrowerPhone: agreement.borrowerPhone,
      borrowerWhatsappOptIn: agreement.borrowerWhatsappOptIn,
      whatsappInviteSentAt: agreement.whatsappInviteSentAt?.toISOString() ?? null,
      createdAt: agreement.createdAt.toISOString()
    };
  }
}
