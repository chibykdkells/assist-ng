import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { P2PAgreementStatus, Prisma } from "@prisma/client";
import { countryLabel } from "../../common/country";
import * as bcrypt from "bcryptjs";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { AcceptPublicP2PAgreementDto } from "./dto/accept-public-p2p-agreement.dto";
import { CreateP2PAgreementDto } from "./dto/create-p2p-agreement.dto";
import { MakeP2PRepaymentDto } from "./dto/make-p2p-repayment.dto";
import { RespondP2PAgreementDto } from "./dto/respond-p2p-agreement.dto";

function publicAppUrl(path: string) {
  const base = (process.env.PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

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
    const borrowerEmail = dto.borrowerEmail?.trim().toLowerCase() || null;
    if (!borrowerEmail && !dto.borrowerPhone) {
      throw new BadRequestException("Add either the borrower's Assist email or their phone number.");
    }

    const lender = await this.prisma.user.findUnique({
      where: { id: lenderId },
      select: { firstName: true, lastName: true }
    });
    if (!lender) {
      throw new NotFoundException("Lender not found.");
    }

    let borrower = borrowerEmail
      ? await this.prisma.user.findUnique({
          where: { email: borrowerEmail },
          select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
        })
      : null;
    if (!borrower && dto.borrowerPhone) {
      borrower = await this.prisma.user.findUnique({
        where: { phone: dto.borrowerPhone },
        select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
      });
    }
    if (!borrower) {
      if (!dto.borrowerPhone) {
        throw new BadRequestException("This borrower isn't on Assist yet. Add their phone number to record the loan.");
      }
      const nameParts = (dto.borrowerName ?? "").trim().split(/\s+/).filter(Boolean);
      const fallbackName = borrowerEmail?.split("@")[0] ?? dto.borrowerPhone;
      const firstName = nameParts[0] ?? fallbackName;
      const lastName = nameParts.slice(1).join(" ") || "(invited)";
      borrower = await this.prisma.user.create({
        data: {
          email: borrowerEmail ?? `phone-${dto.borrowerPhone.replace(/\D/g, "")}-${randomUUID()}@placeholder.assist.local`,
          phone: dto.borrowerPhone,
          firstName,
          lastName,
          passwordHash: `invited-${randomUUID()}`,
          isPlaceholder: true,
          invitedAt: new Date()
        },
        select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
      });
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
    const borrowerWhatsappOptIn = Boolean(dto.borrowerPhone && (dto.borrowerWhatsappOptIn || borrower.isPlaceholder));
    const governingLawCountry = dto.governingLawCountry?.trim().toUpperCase() || "NG";
    const documentTitle = "Personal Lending Agreement";
    const documentBody =
      dto.agreementDocumentBody?.trim() ||
      this.buildP2PAgreementDocument({
        lenderName: `${lender.firstName} ${lender.lastName}`,
        borrowerName: `${borrower.firstName} ${borrower.lastName}`.replace(/\s+\(invited\)$/, ""),
        principalAmount: dto.principalAmount,
        interestAmount,
        totalRepayable,
        purpose: dto.purpose?.trim() || null,
        dueAt,
        governingLawCountry
      });
    const documentHash = this.hashAgreementDocument(documentBody);

    const agreement = await this.prisma.p2PAgreement.create({
      data: {
        lenderId,
        borrowerId: borrower.id,
        principalAmount: dto.principalAmount,
        interestAmount,
        totalRepayable,
        purpose: dto.purpose?.trim() || null,
        governingLawCountry,
        agreementDocumentTitle: documentTitle,
        agreementDocumentBody: documentBody,
        agreementDocumentHash: documentHash,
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
      const link = publicAppUrl(`/agreements/${agreement.id}`);
      await this.notificationsService.sendWhatsAppMessage({
        userId: borrower.id,
        title: "Loan agreement invitation",
        body: `Dear ${borrower.firstName}, ${lenderName} is inviting you to review a loan agreement on Assist NG for NGN ${dto.principalAmount.toLocaleString()}. Open the secure link to review and accept only if you recognize this arrangement.\n${link}`,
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
      if (agreement.acceptedAt) {
        throw new ConflictException("This agreement has already been accepted.");
      }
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

    const borrowerBalance = await this.walletsService.getBalance(borrowerId);
    if (borrowerBalance === null) {
      const updated = await this.prisma.p2PAgreement.update({
        where: { id: agreementId },
        data: {
          acceptedAt: agreement.acceptedAt ?? new Date(),
          acceptedDocumentHash: agreement.agreementDocumentHash,
          respondedAt: agreement.respondedAt
        }
      });
      return { agreement: this.toPublicAgreement(updated), nextStep: "BORROWER_WALLET_REQUIRED" };
    }

    return this.activateAgreement(agreement, borrowerId, {});
  }

  private async activateAgreement(
    agreement: Awaited<ReturnType<P2PAgreementsService["getAgreementOrThrow"]>>,
    actorUserId: string,
    meta: { ip?: string | null; userAgent?: string | null; source?: string } = {}
  ) {
    const borrowerBalance = await this.walletsService.getBalance(agreement.borrowerId);
    if (borrowerBalance === null) {
      throw new BadRequestException("The borrower needs to create a wallet before funds can be disbursed.");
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
      idempotencyKey: `p2p-disburse-debit-${agreement.id}`,
      providerReference: `p2p-loan-${agreement.id}`,
      metadata: { agreementId: agreement.id, role: "LENDER", kind: "DISBURSEMENT" }
    });
    const credit = await this.walletsService.recordTransaction({
      userId: agreement.borrowerId,
      type: "CREDIT",
      amount: principalAmount,
      idempotencyKey: `p2p-disburse-credit-${agreement.id}`,
      providerReference: `p2p-loan-${agreement.id}`,
      metadata: { agreementId: agreement.id, role: "BORROWER", kind: "DISBURSEMENT" }
    });
    if (!credit) {
      throw new BadRequestException("The borrower needs to create a wallet before funds can be disbursed.");
    }

    const now = new Date();
    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreement.id },
      data: {
        status: "ACTIVE",
        respondedAt: now,
        acceptedAt: agreement.acceptedAt ?? now,
        acceptedDocumentHash: agreement.agreementDocumentHash,
        acceptedByIp: meta.ip ?? null,
        acceptedByUserAgent: meta.userAgent ?? null,
        disbursementTransactionId: credit.id
      }
    });

    await this.auditService.record({
      actorUserId,
      action: "P2P_AGREEMENT_ACCEPTED",
      targetType: "P2PAgreement",
      targetId: agreement.id,
      metadata: {
        principalAmount,
        source: meta.source ?? "AUTHENTICATED",
        documentHash: agreement.agreementDocumentHash,
        agreementVersion: agreement.agreementVersion
      }
    });

    await this.notificationsService.create({
      userId: agreement.lenderId,
      type: "SYSTEM",
      title: "Loan agreement accepted",
      body: `The borrower accepted your agreement. NGN ${principalAmount.toLocaleString()} has been disbursed from your wallet.`,
      metadata: { agreementId: agreement.id }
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

  async publicView(agreementId: string) {
    const agreement = await this.prisma.p2PAgreement.findUnique({
      where: { id: agreementId },
      include: {
        lender: { select: { firstName: true, lastName: true } },
        borrower: { select: { firstName: true, isPlaceholder: true } },
        repayments: { orderBy: { paidAt: "desc" }, select: { id: true, amount: true, paidAt: true } }
      }
    });
    if (!agreement) {
      throw new NotFoundException("Agreement not found.");
    }

    return {
      agreement: {
        id: agreement.id,
        lenderName: `${agreement.lender.firstName} ${agreement.lender.lastName}`,
        borrowerFirstName: agreement.borrower.firstName,
        borrowerOnAssist: !agreement.borrower.isPlaceholder,
        principalAmount: Number(agreement.principalAmount),
        interestAmount: Number(agreement.interestAmount),
        totalRepayable: Number(agreement.totalRepayable),
        repaidTotal: Number(agreement.repaidTotal),
        outstanding: Number(agreement.totalRepayable) - Number(agreement.repaidTotal),
        purpose: agreement.purpose,
        dueAt: agreement.dueAt.toISOString(),
        status: agreement.status,
        proposedAt: agreement.proposedAt.toISOString(),
        governingLawCountry: agreement.governingLawCountry,
        agreementDocumentTitle: agreement.agreementDocumentTitle,
        agreementDocumentBody: agreement.agreementDocumentBody,
        agreementDocumentHash: agreement.agreementDocumentHash,
        agreementVersion: agreement.agreementVersion,
        acceptedDocumentHash: agreement.acceptedDocumentHash,
        acceptedAt: agreement.acceptedAt?.toISOString() ?? null,
        repayments: agreement.repayments.map((repayment) => ({
          id: repayment.id,
          amount: Number(repayment.amount),
          paidAt: repayment.paidAt.toISOString()
        }))
      }
    };
  }

  async acceptPublic(
    agreementId: string,
    dto: AcceptPublicP2PAgreementDto,
    meta: { ip?: string | null; userAgent?: string | null }
  ) {
    const agreement = await this.prisma.p2PAgreement.findUnique({
      where: { id: agreementId },
      include: {
        borrower: {
          select: {
            id: true,
            email: true,
            phone: true,
            firstName: true,
            lastName: true,
            isPlaceholder: true
          }
        }
      }
    });
    if (!agreement) {
      throw new NotFoundException("Agreement not found.");
    }
    if (agreement.status !== "PROPOSED") {
      throw new ConflictException("This agreement is no longer awaiting acceptance.");
    }
    if (agreement.acceptedAt) {
      throw new ConflictException("This agreement has already been accepted.");
    }
    if (!agreement.agreementDocumentHash || dto.acceptedDocumentHash !== agreement.agreementDocumentHash) {
      throw new ConflictException("The agreement document changed. Refresh the page and review it again.");
    }

    const email = dto.email.trim().toLowerCase();
    const existingIdentity = await this.prisma.user.findFirst({
      where: {
        id: { not: agreement.borrowerId },
        OR: [{ email }, { phone: dto.phone }]
      },
      select: { id: true }
    });
    if (existingIdentity) {
      throw new ConflictException("That email or phone number belongs to another Assist account.");
    }

    let actorUserId = agreement.borrowerId;
    if (agreement.borrower.isPlaceholder) {
      actorUserId = (
        await this.prisma.user.update({
          where: { id: agreement.borrowerId },
          data: {
            email,
            phone: dto.phone,
            firstName: dto.firstName?.trim() || agreement.borrower.firstName || email.split("@")[0],
            lastName:
              dto.lastName?.trim() ||
              (agreement.borrower.lastName === "(invited)" ? "Borrower" : agreement.borrower.lastName) ||
              "Borrower",
            passwordHash: await bcrypt.hash(dto.password, 12),
            isPlaceholder: false,
            invitedAt: null
          },
          select: { id: true }
        })
      ).id;
    } else if (agreement.borrower.email !== email || agreement.borrower.phone !== dto.phone) {
      throw new ConflictException("Use the email and phone number already attached to this Assist account.");
    }

    const borrowerBalance = await this.walletsService.getBalance(actorUserId);
    if (borrowerBalance === null) {
      const updated = await this.prisma.p2PAgreement.update({
        where: { id: agreementId },
        data: {
          acceptedAt: new Date(),
          acceptedDocumentHash: agreement.agreementDocumentHash,
          acceptedByIp: meta.ip ?? null,
          acceptedByUserAgent: meta.userAgent ?? null
        }
      });
      await this.auditService.record({
        actorUserId,
        action: "P2P_AGREEMENT_ACCEPTED",
        targetType: "P2PAgreement",
        targetId: agreementId,
        metadata: {
          source: "PUBLIC_LINK_PENDING_WALLET",
          documentHash: agreement.agreementDocumentHash,
          agreementVersion: agreement.agreementVersion
        }
      });
      await this.notificationsService.create({
        userId: agreement.lenderId,
        type: "SYSTEM",
        title: "Loan agreement accepted",
        body: "The borrower accepted your loan agreement. Funds will disburse after the borrower creates a wallet.",
        metadata: { agreementId }
      });
      return { agreement: this.toPublicAgreement(updated), nextStep: "BORROWER_WALLET_REQUIRED" };
    }

    return this.activateAgreement(agreement, actorUserId, { ...meta, source: "PUBLIC_LINK" });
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
    governingLawCountry?: string;
    agreementDocumentTitle?: string | null;
    agreementDocumentBody?: string | null;
    agreementDocumentHash?: string | null;
    agreementVersion?: number;
    acceptedDocumentHash?: string | null;
    acceptedAt?: Date | null;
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
      governingLawCountry: agreement.governingLawCountry ?? "NG",
      agreementDocumentTitle: agreement.agreementDocumentTitle ?? null,
      agreementDocumentBody: agreement.agreementDocumentBody ?? null,
      agreementDocumentHash: agreement.agreementDocumentHash ?? null,
      agreementVersion: agreement.agreementVersion ?? 1,
      acceptedDocumentHash: agreement.acceptedDocumentHash ?? null,
      acceptedAt: agreement.acceptedAt?.toISOString() ?? null,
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

  private buildP2PAgreementDocument(input: {
    lenderName: string;
    borrowerName: string;
    principalAmount: number;
    interestAmount: number;
    totalRepayable: number;
    purpose: string | null;
    dueAt: Date;
    governingLawCountry: string;
  }) {
    const principal = `NGN ${input.principalAmount.toLocaleString()}`;
    const interest = `NGN ${input.interestAmount.toLocaleString()}`;
    const total = `NGN ${input.totalRepayable.toLocaleString()}`;
    const dueDate = input.dueAt.toLocaleDateString("en-NG", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    });

    const country = countryLabel(input.governingLawCountry);
    const isNigeria = input.governingLawCountry.trim().toUpperCase() === "NG";
    const evidenceClause = isNigeria
      ? "Electronic acceptance and records are recognised as admissible evidence under the Evidence Act 2011 (Nigeria)."
      : "Electronic acceptance and records may be relied upon as evidence under applicable local law.";
    const generatedDate = new Date().toLocaleDateString("en-NG", { day: "2-digit", month: "long", year: "numeric" });

    const clauses = [
      `PRINCIPAL\nThe Lender agrees to lend ${principal} to the Borrower through Assist wallet rails where available.`,
      `INTEREST OR FEE\nThe Borrower agrees to pay interest or a fee of ${interest}.`,
      `TOTAL REPAYABLE\nThe Borrower agrees to repay a total of ${total}.`,
      `REPAYMENT\nThe Borrower agrees to repay the outstanding balance in full on or before ${dueDate}. Any part-payment recorded on Assist reduces the balance but does not vary the remaining obligation unless both parties agree in writing.`,
      `PURPOSE\n${input.purpose || "Personal lending purpose recorded by the parties."}`,
      "DISBURSEMENT\nFunds move only through wallet ledger entries after the Borrower accepts and holds an eligible wallet.",
      `ACCEPTANCE\nBy accepting this agreement through the Assist review link, the Borrower confirms the lending terms and the contact details used for future notices. ${evidenceClause}`,
      `GOVERNING LAW\nThis agreement is governed by the laws of ${country}. Enforceability and remedies depend on applicable law, the available evidence, and the decision of any competent court or dispute-resolution body.`,
      "RECORD INTEGRITY\nAssist stores the accepted document hash so the accepted version can be verified against later edits or disputes."
    ].map((clause, index) => `${index + 1}. ${clause}`);

    return [
      "Personal Lending Agreement",
      "",
      `This Personal Lending Agreement is made under the laws of ${country} and records the lending terms agreed between the parties below.`,
      "",
      "PARTIES",
      `Lender: ${input.lenderName}`,
      `Borrower: ${input.borrowerName}`,
      `Date prepared: ${generatedDate}`,
      "",
      ...clauses,
      "",
      `Generated by Assist on ${generatedDate}.`
    ].join("\n");
  }

  private hashAgreementDocument(body: string) {
    return createHash("sha256").update(body, "utf8").digest("hex");
  }
}
