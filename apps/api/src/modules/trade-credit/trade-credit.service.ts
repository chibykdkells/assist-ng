import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, TradeCreditAgreementStatus } from "@prisma/client";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { CreateTradeCreditAgreementDto } from "./dto/create-trade-credit-agreement.dto";
import { MakeTradeCreditRepaymentDto } from "./dto/make-trade-credit-repayment.dto";
import { RespondTradeCreditAgreementDto } from "./dto/respond-trade-credit-agreement.dto";

/**
 * Second roadmap use case (docs/21-roadmap-future-use-cases.md, "Trade
 * Credit"): a supplier evaluates a buyer's ATS profile/verification level
 * instead of informal reputation, then extends goods on credit. The key
 * structural difference from P2PAgreementsService: accepting an agreement
 * never moves wallet funds — the goods change hands off-platform. Only
 * repayment (buyer -> supplier) is a real wallet transfer. Reuses the
 * same WalletsService ledger writer and AssistScoreService trust-event
 * pattern P2P agreements established.
 */
@Injectable()
export class TradeCreditService {
  constructor(
    private readonly assistScoreService: AssistScoreService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService,
    private readonly walletsService: WalletsService
  ) {}

  /**
   * Lets a prospective supplier evaluate a buyer using their trust
   * profile instead of informal reputation, before proposing credit —
   * the explicit point of this roadmap use case. Deliberately returns
   * only the score/confidence/verification level, not the buyer's full
   * event history, which stays private to the buyer themselves.
   */
  async lookupBuyer(buyerEmail: string) {
    const buyer = await this.prisma.user.findUnique({
      where: { email: buyerEmail.toLowerCase() },
      select: { id: true, firstName: true, lastName: true, verificationLevel: true }
    });
    if (!buyer) {
      throw new NotFoundException("Buyer not found.");
    }

    const { score } = await this.assistScoreService.getForUser(buyer.id);

    return {
      buyerName: `${buyer.firstName} ${buyer.lastName}`,
      verificationLevel: buyer.verificationLevel,
      assistScore: score.score,
      confidence: score.confidence
    };
  }

  async propose(supplierId: string, dto: CreateTradeCreditAgreementDto) {
    const [supplier, buyer] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: supplierId }, select: { firstName: true, lastName: true } }),
      this.prisma.user.findUnique({
        where: { email: dto.buyerEmail.toLowerCase() },
        select: { id: true, firstName: true, lastName: true }
      })
    ]);
    if (!buyer) {
      throw new NotFoundException("Buyer not found.");
    }
    if (buyer.id === supplierId) {
      throw new BadRequestException("You cannot propose an agreement with yourself.");
    }

    const dueAt = new Date(dto.dueAt);
    if (dueAt.getTime() <= Date.now()) {
      throw new BadRequestException("Due date must be in the future.");
    }

    const buyerWhatsappOptIn = Boolean(dto.buyerPhone && dto.buyerWhatsappOptIn);

    const agreement = await this.prisma.tradeCreditAgreement.create({
      data: {
        supplierId,
        buyerId: buyer.id,
        goodsDescription: dto.goodsDescription,
        creditAmount: dto.creditAmount,
        dueAt,
        buyerPhone: dto.buyerPhone,
        buyerWhatsappOptIn
      }
    });

    await this.auditService.record({
      actorUserId: supplierId,
      action: "TRADE_CREDIT_AGREEMENT_PROPOSED",
      targetType: "TradeCreditAgreement",
      targetId: agreement.id,
      metadata: { buyerId: buyer.id, creditAmount: dto.creditAmount }
    });

    await this.notificationsService.create({
      userId: buyer.id,
      type: "SYSTEM",
      title: "New trade credit agreement proposed",
      body: `You've been offered NGN ${dto.creditAmount.toLocaleString()} in goods on credit for "${dto.goodsDescription}", repayable by ${dueAt.toLocaleDateString()}.`,
      metadata: { agreementId: agreement.id }
    });

    let finalAgreement = agreement;
    if (buyerWhatsappOptIn && supplier) {
      const supplierName = `${supplier.firstName} ${supplier.lastName}`;
      const link = `https://assist.ng/trade-credit/${agreement.id}`;
      await this.notificationsService.sendWhatsAppMessage({
        userId: buyer.id,
        title: "Trade credit agreement invitation",
        body: `Dear ${buyer.firstName}, ${supplierName} is inviting you to sign a trade credit agreement on Assist NG for the sum of NGN ${dto.creditAmount.toLocaleString()}. Click the link below to get started, or ignore if you didn't have this conversation with ${supplierName}.\n${link}`,
        metadata: { agreementId: agreement.id }
      });
      finalAgreement = await this.prisma.tradeCreditAgreement.update({
        where: { id: agreement.id },
        data: { whatsappInviteSentAt: new Date() }
      });
    }

    return {
      agreement: this.toPublicAgreement(finalAgreement),
      nextStep: "AWAIT_BUYER_RESPONSE"
    };
  }

  async respond(agreementId: string, buyerId: string, dto: RespondTradeCreditAgreementDto) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.buyerId !== buyerId) {
      throw new ForbiddenException("Only the buyer can respond to this agreement.");
    }
    if (agreement.status !== "PROPOSED") {
      throw new ConflictException("This agreement is no longer awaiting a response.");
    }

    const nextStatus = dto.status === "ACCEPTED" ? "ACTIVE" : "DECLINED";
    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { status: nextStatus, respondedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: buyerId,
      action: dto.status === "ACCEPTED" ? "TRADE_CREDIT_AGREEMENT_ACCEPTED" : "TRADE_CREDIT_AGREEMENT_DECLINED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: {}
    });

    await this.notificationsService.create({
      userId: agreement.supplierId,
      type: "SYSTEM",
      title: dto.status === "ACCEPTED" ? "Trade credit agreement accepted" : "Trade credit agreement declined",
      body:
        dto.status === "ACCEPTED"
          ? "The buyer accepted your trade credit agreement. No wallet funds move yet — only the resulting repayment is tracked here."
          : "The buyer declined your trade credit agreement.",
      metadata: { agreementId }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: dto.status === "ACCEPTED" ? "AGREEMENT_ACTIVE" : "AGREEMENT_DECLINED"
    };
  }

  async cancel(agreementId: string, supplierId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.supplierId !== supplierId) {
      throw new ForbiddenException("Only the supplier can cancel this agreement.");
    }
    if (agreement.status !== "PROPOSED") {
      throw new ConflictException("Only a proposal still awaiting response can be cancelled.");
    }

    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { status: "CANCELLED", respondedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: supplierId,
      action: "TRADE_CREDIT_AGREEMENT_CANCELLED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: {}
    });

    return { agreement: this.toPublicAgreement(updated), nextStep: "AGREEMENT_CANCELLED" };
  }

  async repay(agreementId: string, buyerId: string, dto: MakeTradeCreditRepaymentDto) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.buyerId !== buyerId) {
      throw new ForbiddenException("Only the buyer can repay this agreement.");
    }
    if (agreement.status !== "ACTIVE") {
      throw new ConflictException("This agreement is not active.");
    }

    const outstanding = Number(agreement.creditAmount) - Number(agreement.repaidTotal);
    if (dto.amount > outstanding) {
      throw new BadRequestException(`Repayment amount exceeds the outstanding balance of NGN ${outstanding.toLocaleString()}.`);
    }

    const buyerBalance = await this.walletsService.getBalance(buyerId);
    if (buyerBalance === null || buyerBalance < dto.amount) {
      throw new BadRequestException(
        `Insufficient wallet balance. You requested to repay NGN ${dto.amount.toLocaleString()} but have NGN ${(buyerBalance ?? 0).toLocaleString()}.`
      );
    }

    await this.walletsService.recordTransaction({
      userId: buyerId,
      type: "DEBIT",
      amount: dto.amount,
      idempotencyKey: `trade-credit-repay-debit-${dto.idempotencyKey}`,
      providerReference: `trade-credit-${agreementId}`,
      metadata: { agreementId, role: "BUYER", kind: "REPAYMENT" }
    });
    const credit = await this.walletsService.recordTransaction({
      userId: agreement.supplierId,
      type: "CREDIT",
      amount: dto.amount,
      idempotencyKey: `trade-credit-repay-credit-${dto.idempotencyKey}`,
      providerReference: `trade-credit-${agreementId}`,
      metadata: { agreementId, role: "SUPPLIER", kind: "REPAYMENT" }
    });

    await this.prisma.tradeCreditRepayment.create({
      data: {
        agreementId,
        amount: dto.amount,
        walletTransactionId: credit?.id,
        idempotencyKey: dto.idempotencyKey
      }
    });

    const nextRepaidTotal = Number(agreement.repaidTotal) + dto.amount;
    const isFullyRepaid = nextRepaidTotal >= Number(agreement.creditAmount);

    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: {
        repaidTotal: nextRepaidTotal,
        ...(isFullyRepaid ? { status: "COMPLETED", completedAt: new Date() } : {})
      }
    });

    await this.auditService.record({
      actorUserId: buyerId,
      action: "TRADE_CREDIT_REPAYMENT_MADE",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: { amount: dto.amount, repaidTotal: nextRepaidTotal }
    });

    if (isFullyRepaid) {
      await this.auditService.record({
        actorUserId: buyerId,
        action: "TRADE_CREDIT_AGREEMENT_COMPLETED",
        targetType: "TradeCreditAgreement",
        targetId: agreementId,
        metadata: {}
      });

      const repaidOnTime = agreement.dueAt.getTime() >= Date.now();
      await this.assistScoreService.recordEvent({
        userId: buyerId,
        eventType: "ON_TIME_PAYMENT",
        points: repaidOnTime ? 5 : 2,
        metadata: { agreementId, kind: "TRADE_CREDIT_REPAID", repaidOnTime, creditAmount: Number(agreement.creditAmount) }
      });
    }

    await this.notificationsService.create({
      userId: agreement.supplierId,
      type: "SYSTEM",
      title: isFullyRepaid ? "Trade credit fully repaid" : "Trade credit repayment received",
      body: `NGN ${dto.amount.toLocaleString()} repaid${isFullyRepaid ? " — the agreement is now fully settled." : "."}`,
      metadata: { agreementId }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: isFullyRepaid ? "AGREEMENT_COMPLETED" : "REPAYMENT_RECORDED"
    };
  }

  async evaluate(agreementId: string, requesterId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.supplierId !== requesterId && agreement.buyerId !== requesterId) {
      throw new ForbiddenException("You are not a party to this agreement.");
    }
    if (agreement.status !== "ACTIVE" || agreement.dueAt.getTime() > Date.now()) {
      return { agreement: this.toPublicAgreement(agreement) };
    }

    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { status: "DEFAULTED", defaultedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: requesterId,
      action: "TRADE_CREDIT_AGREEMENT_DEFAULTED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: { outstanding: Number(agreement.creditAmount) - Number(agreement.repaidTotal) }
    });

    await this.assistScoreService.recordEvent({
      userId: agreement.buyerId,
      eventType: "DEFAULT",
      points: -20,
      metadata: {
        agreementId,
        kind: "TRADE_CREDIT_DEFAULTED",
        outstanding: Number(agreement.creditAmount) - Number(agreement.repaidTotal)
      }
    });

    await Promise.all(
      [agreement.supplierId, agreement.buyerId].map((userId) =>
        this.notificationsService.create({
          userId,
          type: "SYSTEM",
          title: "Trade credit agreement defaulted",
          body: "This agreement passed its due date without being fully repaid and is now marked as defaulted.",
          metadata: { agreementId }
        })
      )
    );

    return { agreement: this.toPublicAgreement(updated) };
  }

  async sendDueReminders() {
    const REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000;
    const now = new Date();

    const dueSoon = await this.prisma.tradeCreditAgreement.findMany({
      where: {
        status: "ACTIVE",
        reminderSentAt: null,
        dueAt: { gte: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) }
      }
    });

    for (const agreement of dueSoon) {
      const outstanding = Number(agreement.creditAmount) - Number(agreement.repaidTotal);
      await this.notificationsService.create({
        userId: agreement.buyerId,
        type: "SYSTEM",
        title: "Trade credit repayment due soon",
        body: `NGN ${outstanding.toLocaleString()} is due by ${agreement.dueAt.toLocaleDateString()}.`,
        metadata: { agreementId: agreement.id }
      });
      await this.notificationsService.create({
        userId: agreement.supplierId,
        type: "SYSTEM",
        title: "Trade credit repayment due soon",
        body: `Your buyer's NGN ${outstanding.toLocaleString()} repayment is due by ${agreement.dueAt.toLocaleDateString()}.`,
        metadata: { agreementId: agreement.id }
      });
      await this.prisma.tradeCreditAgreement.update({
        where: { id: agreement.id },
        data: { reminderSentAt: now }
      });
    }

    return { remindersSent: dueSoon.length };
  }

  async listAllForOversight(filters: { status?: string } = {}) {
    const validStatuses: TradeCreditAgreementStatus[] = ["PROPOSED", "ACTIVE", "DECLINED", "CANCELLED", "COMPLETED", "DEFAULTED"];
    const status = validStatuses.find((value) => value === filters.status);
    const where: Prisma.TradeCreditAgreementWhereInput = status ? { status } : {};

    const agreements = await this.prisma.tradeCreditAgreement.findMany({
      where,
      include: {
        supplier: { select: { firstName: true, lastName: true, email: true } },
        buyer: { select: { firstName: true, lastName: true, email: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 200
    });

    const [activeExposure, defaultedExposure] = await Promise.all([
      this.prisma.tradeCreditAgreement.aggregate({
        where: { status: "ACTIVE" },
        _sum: { creditAmount: true, repaidTotal: true },
        _count: { _all: true }
      }),
      this.prisma.tradeCreditAgreement.aggregate({
        where: { status: "DEFAULTED" },
        _sum: { creditAmount: true, repaidTotal: true },
        _count: { _all: true }
      })
    ]);

    return {
      agreements: agreements.map((agreement) => ({
        ...this.toPublicAgreement(agreement),
        supplierName: `${agreement.supplier.firstName} ${agreement.supplier.lastName}`,
        supplierEmail: agreement.supplier.email,
        buyerName: `${agreement.buyer.firstName} ${agreement.buyer.lastName}`,
        buyerEmail: agreement.buyer.email
      })),
      summary: {
        activeCount: activeExposure._count._all,
        activeOutstanding: Number(activeExposure._sum.creditAmount ?? 0) - Number(activeExposure._sum.repaidTotal ?? 0),
        defaultedCount: defaultedExposure._count._all,
        defaultedOutstanding:
          Number(defaultedExposure._sum.creditAmount ?? 0) - Number(defaultedExposure._sum.repaidTotal ?? 0)
      }
    };
  }

  async listMine(userId: string) {
    const agreements = await this.prisma.tradeCreditAgreement.findMany({
      where: { OR: [{ supplierId: userId }, { buyerId: userId }] },
      orderBy: { createdAt: "desc" }
    });

    return { agreements: agreements.map((agreement) => this.toPublicAgreement(agreement)) };
  }

  async detail(agreementId: string, userId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    if (agreement.supplierId !== userId && agreement.buyerId !== userId) {
      throw new ForbiddenException("You are not a party to this agreement.");
    }

    const [supplier, buyer, repayments] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: agreement.supplierId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.user.findUnique({ where: { id: agreement.buyerId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.tradeCreditRepayment.findMany({ where: { agreementId }, orderBy: { paidAt: "desc" } })
    ]);

    return {
      agreement: this.toPublicAgreement(agreement),
      supplierName: supplier ? `${supplier.firstName} ${supplier.lastName}` : agreement.supplierId,
      supplierEmail: supplier?.email ?? null,
      buyerName: buyer ? `${buyer.firstName} ${buyer.lastName}` : agreement.buyerId,
      buyerEmail: buyer?.email ?? null,
      repayments: repayments.map((repayment) => ({
        id: repayment.id,
        amount: Number(repayment.amount),
        paidAt: repayment.paidAt.toISOString()
      }))
    };
  }

  private async getAgreementOrThrow(agreementId: string) {
    const agreement = await this.prisma.tradeCreditAgreement.findUnique({ where: { id: agreementId } });
    if (!agreement) {
      throw new NotFoundException("Agreement not found.");
    }
    return agreement;
  }

  private toPublicAgreement(agreement: {
    id: string;
    supplierId: string;
    buyerId: string;
    goodsDescription: string;
    creditAmount: unknown;
    repaidTotal: unknown;
    dueAt: Date;
    status: string;
    proposedAt: Date;
    respondedAt: Date | null;
    completedAt: Date | null;
    defaultedAt: Date | null;
    reminderSentAt: Date | null;
    buyerPhone: string | null;
    buyerWhatsappOptIn: boolean;
    whatsappInviteSentAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: agreement.id,
      supplierId: agreement.supplierId,
      buyerId: agreement.buyerId,
      goodsDescription: agreement.goodsDescription,
      creditAmount: Number(agreement.creditAmount),
      repaidTotal: Number(agreement.repaidTotal),
      outstanding: Number(agreement.creditAmount) - Number(agreement.repaidTotal),
      dueAt: agreement.dueAt.toISOString(),
      status: agreement.status,
      proposedAt: agreement.proposedAt.toISOString(),
      respondedAt: agreement.respondedAt?.toISOString() ?? null,
      completedAt: agreement.completedAt?.toISOString() ?? null,
      defaultedAt: agreement.defaultedAt?.toISOString() ?? null,
      reminderSentAt: agreement.reminderSentAt?.toISOString() ?? null,
      buyerPhone: agreement.buyerPhone,
      buyerWhatsappOptIn: agreement.buyerWhatsappOptIn,
      whatsappInviteSentAt: agreement.whatsappInviteSentAt?.toISOString() ?? null,
      createdAt: agreement.createdAt.toISOString()
    };
  }
}
