import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  P2PAgreementStatus,
  P2PPaymentConfirmation,
  P2PPaymentMethod,
  P2PScheduleFrequency,
  Prisma
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { addPeriods, buildAgreementDocument, planSchedule, specFor } from "./agreement-types";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { brandUrl } from "@assist/shared";
import { AcceptPublicP2PAgreementDto } from "./dto/accept-public-p2p-agreement.dto";
import { CreateP2PAgreementDto } from "./dto/create-p2p-agreement.dto";
import { MakeP2PRepaymentDto } from "./dto/make-p2p-repayment.dto";
import { RespondP2PAgreementDto } from "./dto/respond-p2p-agreement.dto";

// Shared links (WhatsApp invites, receipt/accept pages) resolve to the
// configured primary domain (PUBLIC_APP_URL in dev = the machine's LAN IP so
// they open on a phone; the live domain, assist.africa, in production).
function publicAppUrl(path: string) {
  return brandUrl(path);
}

/**
 * Peer-to-peer agreements of every kind (docs/21-roadmap-future-use-cases.md).
 * Assist never holds or lends money itself — where funds do move, they are
 * wallet transfers between the parties' own wallets via the same
 * WalletsService#recordTransaction() ledger writer the rest of the platform
 * uses.
 *
 * Originally lending-only; now type-discriminated (see ./agreement-types.ts)
 * because reliability outside borrowing — rent, installments, contracted work —
 * is just as strong a trust signal and far more widely held. Two rules follow
 * from that generalisation:
 *
 *  - Only LENDING disburses on acceptance. A landlord does not pay their tenant
 *    on signing, so every other type activates without moving money.
 *  - Scheduled types settle period by period, so "paid year two's rent on the
 *    anniversary" is recorded as its own fact rather than smeared across a
 *    single balance.
 *
 * Completing or defaulting feeds the obligor's Assist Score (AssistScoreEvent
 * has nullable groupId/cycleId specifically so it can represent non-group trust
 * signals like this one). The obligee's score is untouched: choosing to lend or
 * let a flat and being paid isn't a signal about their own reliability the way
 * paying is for the obligor.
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

  async lookupBorrower(borrowerEmail: string) {
    const borrower = await this.prisma.user.findUnique({
      where: { email: borrowerEmail.toLowerCase() },
      select: { id: true, firstName: true, lastName: true, verificationLevel: true }
    });
    if (!borrower) {
      throw new NotFoundException("Borrower not found.");
    }

    const { score } = await this.assistScoreService.getForUser(borrower.id);

    // Calculate payment history for risk indicators
    const agreements = await this.prisma.p2PAgreement.findMany({
      where: { borrowerId: borrower.id },
      select: { status: true, completedAt: true, defaultedAt: true, respondedAt: true, dueAt: true }
    });

    const totalAgreements = agreements.length;
    const completedAgreements = agreements.filter(a => a.status === "COMPLETED").length;
    const defaultedAgreements = agreements.filter(a => a.status === "DEFAULTED").length;
    const activeAgreements = agreements.filter(a => a.status === "ACTIVE" || a.status === "PROPOSED").length;

    // Calculate on-time payment rate: agreements completed on or before due date
    const completedOnTime = agreements.filter(a =>
      a.status === "COMPLETED" && a.completedAt && a.dueAt.getTime() >= a.completedAt.getTime()
    ).length;
    const onTimePaymentRate = totalAgreements > 0 ? Math.round((completedOnTime / totalAgreements) * 100) : 0;

    // Determine financial trust tier based on score
    const getTrustTier = (s: number) => {
      if (s < 350) return "NEW";
      if (s < 500) return "GROWING";
      if (s < 700) return "ESTABLISHED";
      if (s < 900) return "TRUSTED";
      return "PREMIER";
    };

    const trustTier = getTrustTier(score.score);

    return {
      borrowerName: `${borrower.firstName} ${borrower.lastName}`,
      verificationLevel: borrower.verificationLevel,
      assistScore: score.score,
      confidence: score.confidence,
      financialTrustTier: trustTier,
      onTimePaymentRate,
      totalAgreements,
      completedAgreements,
      defaultedAgreements,
      activeAgreements
    };
  }

  async lookupBorrowerByType(borrowerEmail: string, agreementType: string) {
    const borrower = await this.prisma.user.findUnique({
      where: { email: borrowerEmail.toLowerCase() },
      select: { id: true, firstName: true, lastName: true, verificationLevel: true }
    });
    if (!borrower) {
      throw new NotFoundException("Borrower not found.");
    }

    const { score } = await this.assistScoreService.getForUser(borrower.id);

    // Filter agreements by type for type-specific metrics
    const agreements = await this.prisma.p2PAgreement.findMany({
      where: { borrowerId: borrower.id, type: agreementType as any },
      select: {
        status: true,
        completedAt: true,
        defaultedAt: true,
        respondedAt: true,
        dueAt: true,
        principalAmount: true,
        createdAt: true
      }
    });

    const getTrustTier = (s: number) => {
      if (s < 350) return "NEW";
      if (s < 500) return "GROWING";
      if (s < 700) return "ESTABLISHED";
      if (s < 900) return "TRUSTED";
      return "PREMIER";
    };

    const trustTier = getTrustTier(score.score);
    const baseResponse = {
      borrowerName: `${borrower.firstName} ${borrower.lastName}`,
      verificationLevel: borrower.verificationLevel,
      assistScore: score.score,
      confidence: score.confidence,
      financialTrustTier: trustTier
    };

    // Type-specific metrics
    const totalAgreements = agreements.length;
    const completedAgreements = agreements.filter(a => a.status === "COMPLETED").length;
    const defaultedAgreements = agreements.filter(a => a.status === "DEFAULTED").length;
    const activeAgreements = agreements.filter(a => a.status === "ACTIVE" || a.status === "PROPOSED").length;

    const completedOnTime = agreements.filter(a =>
      a.status === "COMPLETED" && a.completedAt && a.dueAt.getTime() >= a.completedAt.getTime()
    ).length;
    const onTimeRate = totalAgreements > 0 ? Math.round((completedOnTime / totalAgreements) * 100) : 0;

    const totalAmount = agreements.reduce((sum, a) => sum + (a.principalAmount || 0), 0);

    // Type-specific response
    switch (agreementType.toUpperCase()) {
      case "RENT":
        return {
          ...baseResponse,
          type: "RENT",
          onTimePaymentRate: onTimeRate,
          completedTenancies: completedAgreements,
          activeTenancies: activeAgreements,
          evictionHistory: defaultedAgreements,
          totalTenancies: totalAgreements,
          totalRentPaid: totalAmount,
          metric: "On-time Rent Payment"
        };

      case "SERVICE":
        return {
          ...baseResponse,
          type: "SERVICE",
          completionRate: onTimeRate,
          completedServices: completedAgreements,
          activeServices: activeAgreements,
          disputedServices: defaultedAgreements,
          totalServices: totalAgreements,
          totalServiceValue: totalAmount,
          metric: "Service Completion Rate"
        };

      case "INSTALLMENT":
        return {
          ...baseResponse,
          type: "INSTALLMENT",
          onTimePaymentRate: onTimeRate,
          completedInstallments: completedAgreements,
          activeInstallments: activeAgreements,
          defaultedInstallments: defaultedAgreements,
          totalInstallments: totalAgreements,
          totalFinanced: totalAmount,
          metric: "On-time Installment Payment"
        };

      case "SALARY_ADVANCE":
        return {
          ...baseResponse,
          type: "SALARY_ADVANCE",
          repaymentRate: onTimeRate,
          completedAdvances: completedAgreements,
          activeAdvances: activeAgreements,
          defaultedAdvances: defaultedAgreements,
          totalAdvances: totalAgreements,
          totalAdvanced: totalAmount,
          metric: "Advance Repayment Rate"
        };

      case "LENDING":
      default:
        return {
          ...baseResponse,
          type: "LENDING",
          onTimePaymentRate: onTimeRate,
          completedAgreements,
          activeAgreements,
          defaultedAgreementsCount: defaultedAgreements,
          totalAgreements,
          metric: "On-time Loan Repayment"
        };
    }
  }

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

    const agreementType = dto.agreementType ?? "LENDING";
    const spec = specFor(agreementType);
    const frequency: P2PScheduleFrequency = dto.scheduleFrequency ?? spec.allowedFrequencies[0];
    if (!spec.allowedFrequencies.includes(frequency)) {
      throw new BadRequestException(
        `A ${spec.label.toLowerCase()} agreement cannot use a ${frequency.toLowerCase()} schedule.`
      );
    }
    const isScheduled = frequency !== "ONE_OFF";
    const periodCount = isScheduled ? dto.periodCount ?? 1 : 1;

    if (isScheduled && !dto.startAt) {
      throw new BadRequestException(`Set the date the ${spec.label.toLowerCase()} agreement starts.`);
    }
    const startAt = dto.startAt ? new Date(dto.startAt) : null;

    // A one-off loan is due at the end of its term, so the lender supplies the
    // date. A schedule derives its own end from the last period, which is the
    // only way the two can't contradict each other.
    const dueAt = isScheduled
      ? addPeriods(startAt!, frequency, periodCount)
      : dto.dueAt
        ? new Date(dto.dueAt)
        : null;
    if (!dueAt) {
      throw new BadRequestException("Set a due date.");
    }
    if (dueAt.getTime() <= Date.now()) {
      throw new BadRequestException("Due date must be in the future.");
    }

    // Interest only applies to LENDING (the sole type that lends principal to be
    // repaid with a charge) AND only when the lender opted in — a rent or service
    // agreement never carries interest, and a lender who didn't enable it charges
    // zero regardless of any amount sent.
    const interestEnabled = Boolean(agreementType === "LENDING" && dto.interestEnabled);
    const interestAmount = interestEnabled ? dto.interestAmount ?? 0 : 0;
    // For scheduled types principalAmount is per-period, so the total is the
    // per-period amount times the number of periods — one year's rent × 2 for a
    // 2-year tenancy.
    const totalRepayable = isScheduled
      ? dto.principalAmount * periodCount + interestAmount
      : dto.principalAmount + interestAmount;
    const depositAmount = spec.supportsDeposit && dto.depositAmount ? dto.depositAmount : null;
    const subjectReference = spec.subjectLabel ? dto.subjectReference?.trim() || null : null;

    const schedule = planSchedule({
      frequency,
      periodCount,
      amountPerPeriod: dto.principalAmount,
      startAt: startAt ?? new Date(),
      oneOffDueAt: dueAt,
      oneOffAmount: totalRepayable
    });

    const borrowerWhatsappOptIn = Boolean(dto.borrowerPhone && (dto.borrowerWhatsappOptIn || borrower.isPlaceholder));
    const requireDirectDebit = Boolean(agreementType === "LENDING" && dto.requireDirectDebit);
    const governingLawCountry = dto.governingLawCountry?.trim().toUpperCase() || "NG";
    const documentTitle = spec.documentTitle;
    const documentBody =
      dto.agreementDocumentBody?.trim() ||
      buildAgreementDocument({
        type: agreementType,
        obligeeName: `${lender.firstName} ${lender.lastName}`,
        obligorName: `${borrower.firstName} ${borrower.lastName}`.replace(/\s+\(invited\)$/, ""),
        principalAmount: dto.principalAmount,
        interestAmount,
        totalRepayable,
        depositAmount,
        subjectReference,
        purpose: dto.purpose?.trim() || null,
        frequency,
        periodCount,
        startAt,
        dueAt,
        governingLawCountry,
        schedule
      });
    const documentHash = this.hashAgreementDocument(documentBody);

    const agreement = await this.prisma.p2PAgreement.create({
      data: {
        agreementType,
        lenderId,
        borrowerId: borrower.id,
        principalAmount: dto.principalAmount,
        interestEnabled,
        interestAmount,
        totalRepayable,
        subjectReference,
        depositAmount,
        scheduleFrequency: frequency,
        periodCount,
        startAt,
        purpose: dto.purpose?.trim() || null,
        governingLawCountry,
        agreementDocumentTitle: documentTitle,
        agreementDocumentBody: documentBody,
        agreementDocumentHash: documentHash,
        dueAt,
        borrowerPhone: dto.borrowerPhone,
        borrowerWhatsappOptIn,
        requireDirectDebit,
        schedulePeriods: {
          create: schedule.map((period) => ({
            sequence: period.sequence,
            amountDue: period.amountDue,
            dueAt: period.dueAt,
            periodStart: period.periodStart,
            periodEnd: period.periodEnd
          }))
        }
      }
    });

    await this.auditService.record({
      actorUserId: lenderId,
      action: "P2P_AGREEMENT_PROPOSED",
      targetType: "P2PAgreement",
      targetId: agreement.id,
      metadata: { agreementType, borrowerId: borrower.id, principalAmount: dto.principalAmount, totalRepayable }
    });

    await this.notificationsService.create({
      userId: borrower.id,
      type: "SYSTEM",
      title: `New ${spec.label.toLowerCase()} agreement proposed`,
      body:
        agreementType === "LENDING"
          ? `You've been offered a loan of NGN ${dto.principalAmount.toLocaleString()}, repayable as NGN ${totalRepayable.toLocaleString()} by ${dueAt.toLocaleDateString()}.`
          : `${lender.firstName} ${lender.lastName} has prepared a ${spec.documentTitle.toLowerCase()} for you totalling NGN ${totalRepayable.toLocaleString()}. Review it to accept.`,
      metadata: { agreementId: agreement.id, agreementType }
    });

    let finalAgreement = agreement;
    if (borrowerWhatsappOptIn && lender) {
      const lenderName = `${lender.firstName} ${lender.lastName}`;
      const link = publicAppUrl(`/agreements/${agreement.id}`);
      await this.notificationsService.sendWhatsAppMessage({
        userId: borrower.id,
        title: `${spec.documentTitle} invitation`,
        body: `Dear ${borrower.firstName}, ${lenderName} is inviting you to review a ${spec.documentTitle.toLowerCase()} on Assist for NGN ${totalRepayable.toLocaleString()}. Open the secure link to review and accept only if you recognize this arrangement.\n${link}`,
        metadata: { agreementId: agreement.id, agreementType }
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

    // Only a loan is blocked by a missing wallet, because only a loan has funds
    // to land in one. A tenant can sign a tenancy today and set up a wallet
    // before the first rent falls due.
    if (specFor(agreement.agreementType).disbursesOnAcceptance) {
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

      // Check if lender requires direct debit (bank link) before disbursement
      if (agreement.requireDirectDebit) {
        const bankLink = await this.prisma.userBankLink.findUnique({
          where: { userId: borrowerId }
        });
        if (!bankLink || bankLink.status !== "VERIFIED") {
          const updated = await this.prisma.p2PAgreement.update({
            where: { id: agreementId },
            data: {
              acceptedAt: agreement.acceptedAt ?? new Date(),
              acceptedDocumentHash: agreement.agreementDocumentHash,
              respondedAt: agreement.respondedAt
            }
          });
          return { agreement: this.toPublicAgreement(updated), nextStep: "BORROWER_BANK_LINK_REQUIRED" };
        }
      }
    }

    return this.activateAgreement(agreement, borrowerId, {});
  }

  private async activateAgreement(
    agreement: Awaited<ReturnType<P2PAgreementsService["getAgreementOrThrow"]>>,
    actorUserId: string,
    meta: { ip?: string | null; userAgent?: string | null; source?: string } = {}
  ) {
    const spec = specFor(agreement.agreementType);
    const now = new Date();

    // Non-lending types record an obligation that already exists in the real
    // world — the landlord let the flat, the seller handed over the goods. There
    // is nothing to disburse, so activation must not touch either wallet.
    let disbursementTransactionId: string | null = null;
    if (spec.disbursesOnAcceptance) {
      disbursementTransactionId = await this.disburse(agreement);
    }

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreement.id },
      data: {
        status: "ACTIVE",
        respondedAt: now,
        acceptedAt: agreement.acceptedAt ?? now,
        acceptedDocumentHash: agreement.agreementDocumentHash,
        acceptedByIp: meta.ip ?? null,
        acceptedByUserAgent: meta.userAgent ?? null,
        ...(disbursementTransactionId ? { disbursementTransactionId } : {})
      }
    });

    await this.auditService.record({
      actorUserId,
      action: "P2P_AGREEMENT_ACCEPTED",
      targetType: "P2PAgreement",
      targetId: agreement.id,
      metadata: {
        agreementType: agreement.agreementType,
        principalAmount: Number(agreement.principalAmount),
        disbursed: Boolean(disbursementTransactionId),
        source: meta.source ?? "AUTHENTICATED",
        documentHash: agreement.agreementDocumentHash,
        agreementVersion: agreement.agreementVersion
      }
    });

    await this.notificationsService.create({
      userId: agreement.lenderId,
      type: "SYSTEM",
      title: `${spec.documentTitle} accepted`,
      body: disbursementTransactionId
        ? `The ${spec.obligorLabel.toLowerCase()} accepted your agreement. NGN ${Number(
            agreement.principalAmount
          ).toLocaleString()} has been disbursed from your wallet.`
        : `The ${spec.obligorLabel.toLowerCase()} accepted your agreement. Payments will be recorded against it as they are made.`,
      metadata: { agreementId: agreement.id }
    });

    return { agreement: this.toPublicAgreement(updated), nextStep: "AGREEMENT_ACTIVE" };
  }

  /** Lender wallet → borrower wallet. LENDING only. Returns the credit tx id. */
  private async disburse(agreement: Awaited<ReturnType<P2PAgreementsService["getAgreementOrThrow"]>>) {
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
    return credit.id;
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

    const paidAt = dto.paidAt ? new Date(dto.paidAt) : new Date();
    if (paidAt.getTime() > Date.now() + 60_000) {
      throw new BadRequestException("A payment date cannot be in the future.");
    }
    const outstanding = Number(agreement.totalRepayable) - Number(agreement.repaidTotal);
    if (dto.amount > outstanding) {
      throw new BadRequestException(
        `Payment exceeds the outstanding balance of NGN ${outstanding.toLocaleString()}.`
      );
    }

    // Reports of payments made outside Assist sit PENDING and don't reduce
    // repaidTotal until confirmed, so a naive outstanding check would let a payer
    // stack several reports covering the same debt. Reserve the amount already
    // reported-but-unconfirmed and reject a new report that exceeds what's left,
    // so payers get a clear early error instead of a doomed duplicate.
    const pendingReported = await this.prisma.p2PRepayment.aggregate({
      where: { agreementId, confirmation: "PENDING" },
      _sum: { amount: true }
    });
    const reservedOutstanding = outstanding - Number(pendingReported._sum.amount ?? 0);
    if (dto.method !== "WALLET" && dto.amount > reservedOutstanding) {
      throw new BadRequestException(
        reservedOutstanding <= 0
          ? "You've already reported payments covering the full balance. Wait for the other party to confirm them before reporting more."
          : `You've already reported payments awaiting confirmation. Only NGN ${reservedOutstanding.toLocaleString()} of the balance is left to report.`
      );
    }

    const spec = specFor(agreement.agreementType);
    const method = dto.method ?? "WALLET";
    let walletTransactionId: string | null = null;
    let confirmation: P2PPaymentConfirmation;

    if (method === "WALLET") {
      // Both wallets must exist BEFORE anything is debited. The payee's credit
      // silently returns null when they have no wallet — which previously left
      // the payer debited and nobody credited, destroying the money. Wallets are
      // opt-in, so a payee without one is ordinary, not an edge case.
      const payeeBalance = await this.walletsService.getBalance(agreement.lenderId);
      if (payeeBalance === null) {
        throw new BadRequestException(
          `The ${spec.obligeeLabel.toLowerCase()} has not set up an Assist wallet, so payment cannot be sent through Assist. If you paid them directly, record it as a payment made outside Assist instead.`
        );
      }
      const payerBalance = await this.walletsService.getBalance(borrowerId);
      if (payerBalance === null || payerBalance < dto.amount) {
        throw new BadRequestException(
          `Insufficient wallet balance. You tried to pay NGN ${dto.amount.toLocaleString()} but have NGN ${(payerBalance ?? 0).toLocaleString()}.`
        );
      }

      await this.walletsService.recordTransaction({
        userId: borrowerId,
        type: "DEBIT",
        amount: dto.amount,
        idempotencyKey: `p2p-repay-debit-${dto.idempotencyKey}`,
        providerReference: `p2p-loan-${agreementId}`,
        // agreementType lets the wallet history say "Rent payment" / "Installment
        // payment" etc. rather than mislabelling everything as lending.
        metadata: { agreementId, agreementType: agreement.agreementType, role: "BORROWER", kind: "REPAYMENT" }
      });
      const credit = await this.walletsService.recordTransaction({
        userId: agreement.lenderId,
        type: "CREDIT",
        amount: dto.amount,
        idempotencyKey: `p2p-repay-credit-${dto.idempotencyKey}`,
        providerReference: `p2p-loan-${agreementId}`,
        metadata: { agreementId, agreementType: agreement.agreementType, role: "LENDER", kind: "REPAYMENT" }
      });
      if (!credit) {
        // Guarded above, so this is a race (payee deleted their wallet mid-flight).
        // Fail loudly rather than let the debit stand unmatched.
        throw new ConflictException(
          `The ${spec.obligeeLabel.toLowerCase()}'s wallet became unavailable. The payment was not completed — please try again.`
        );
      }
      walletTransactionId = credit.id;
      confirmation = "WITNESSED";
    } else {
      // Paid outside Assist: no money moves here, and this is only the payer's
      // claim until the payee confirms it. Settling or scoring it now would let
      // anyone raise their own trust score by asserting payments they never made.
      confirmation = "PENDING";
    }

    const repayment = await this.prisma.p2PRepayment.create({
      data: {
        agreementId,
        amount: dto.amount,
        method,
        confirmation,
        payerReference: dto.payerReference?.trim() || null,
        receiptNumber: await this.nextReceiptNumber(),
        confirmationToken: confirmation === "PENDING" ? randomUUID() : null,
        walletTransactionId,
        paidAt,
        idempotencyKey: dto.idempotencyKey
      }
    });

    await this.auditService.record({
      actorUserId: borrowerId,
      action: "P2P_REPAYMENT_MADE",
      targetType: "P2PAgreement",
      targetId: agreementId,
      metadata: {
        agreementType: agreement.agreementType,
        amount: dto.amount,
        method,
        confirmation,
        receiptNumber: repayment.receiptNumber
      }
    });

    if (confirmation === "PENDING") {
      await this.notificationsService.create({
        userId: agreement.lenderId,
        type: "SYSTEM",
        title: "Payment reported",
        body: `NGN ${dto.amount.toLocaleString()} was reported as paid outside Assist. Confirm it so the record is settled.`,
        metadata: { agreementId, repaymentId: repayment.id }
      });
      return {
        agreement: this.toPublicAgreement(agreement),
        repayment: this.toPublicRepayment(repayment),
        // Returned ONLY here, to the payer, so they can share the confirm link.
        // Never surfaced in the detail list (both parties read that); the reusable
        // mapper deliberately omits it. Whoever holds the token can confirm, so
        // treat it as a share credential, not a display field.
        shareToken: repayment.confirmationToken,
        nextStep: "AWAITING_PAYEE_CONFIRMATION"
      };
    }

    const result = await this.settlePayment(repayment.id);
    return { ...result, repayment: this.toPublicRepayment(repayment), nextStep: result.nextStep };
  }

  /**
   * Applies a payment that Assist can stand behind — either because it moved
   * through our own ledger (WITNESSED) or because the payee confirmed receiving
   * it (CONFIRMED). Settles the schedule, reduces the balance and scores the
   * periods cleared. Split out of repay() so both routes share one path.
   */
  private async settlePayment(repaymentId: string) {
    const repayment = await this.prisma.p2PRepayment.findUniqueOrThrow({
      where: { id: repaymentId },
      include: { agreement: true }
    });
    const agreement = repayment.agreement;
    const amount = Number(repayment.amount);
    const settled = await this.applyPaymentToSchedule(agreement.id, amount, repayment.paidAt);

    await this.prisma.p2PRepayment.update({
      where: { id: repayment.id },
      data: { periodId: settled.appliedTo[0]?.id ?? null }
    });

    // Credit only what the schedule absorbed, not the raw amount. If two payments
    // are confirmed against one obligation, the second finds no open period,
    // applies nothing, and cannot push repaidTotal past totalRepayable.
    const nextRepaidTotal = Number(agreement.repaidTotal) + settled.appliedTotal;
    const isFullyRepaid = nextRepaidTotal >= Number(agreement.totalRepayable);
    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreement.id },
      data: {
        repaidTotal: nextRepaidTotal,
        ...(isFullyRepaid ? { status: "COMPLETED", completedAt: new Date() } : {})
      }
    });

    // Score each period as it is cleared, rather than once at the end. This is
    // the whole point of the schedule: a tenant who pays every renewal on the
    // anniversary earns the signal each time, and one who clears two years of
    // arrears on the last day cannot look identical to them.
    for (const period of settled.completed) {
      await this.assistScoreService.recordEvent({
        userId: agreement.borrowerId,
        eventType: period.settledOnTime ? "ON_TIME_PAYMENT" : "PAID_DURING_GRACE",
        points: period.settledOnTime ? 5 : 2,
        metadata: {
          agreementId: agreement.id,
          agreementType: agreement.agreementType,
          kind: "P2P_PERIOD_SETTLED",
          sequence: period.sequence,
          settledOnTime: period.settledOnTime,
          amountDue: period.amountDue,
          method: repayment.method,
          confirmation: repayment.confirmation
        }
      });
    }

    if (isFullyRepaid) {
      await this.auditService.record({
        actorUserId: agreement.borrowerId,
        action: "P2P_AGREEMENT_COMPLETED",
        targetType: "P2PAgreement",
        targetId: agreement.id,
        metadata: { agreementType: agreement.agreementType }
      });

      // Both sides earn: the provider (lender / landlord / service provider) is
      // credited for successfully conducting and completing the deal, not only
      // the payer who repaid it.
      await this.assistScoreService.recordEvent({
        userId: agreement.lenderId,
        eventType: "DEAL_COMPLETED",
        points: 25,
        metadata: {
          agreementId: agreement.id,
          agreementType: agreement.agreementType,
          kind: "P2P_DEAL_COMPLETED",
          role: "PROVIDER"
        }
      });
    }

    const spec = specFor(agreement.agreementType);
    await this.notificationsService.create({
      userId: agreement.lenderId,
      type: "SYSTEM",
      title: isFullyRepaid ? `${spec.documentTitle} fully settled` : "Payment received",
      body: `NGN ${amount.toLocaleString()} paid${isFullyRepaid ? " — the agreement is now fully settled." : "."}`,
      metadata: { agreementId: agreement.id }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: isFullyRepaid ? "AGREEMENT_COMPLETED" : "REPAYMENT_RECORDED"
    };
  }

  /**
   * Sequential, human-quotable receipt id (ASR-000123), like a bank's. Drawn
   * from a Postgres sequence rather than COUNT(*)+1 so two concurrent payments
   * can't be handed the same number and collide on the unique index.
   */
  private async nextReceiptNumber() {
    const [{ nextval }] = await this.prisma.$queryRaw<{ nextval: bigint }[]>`
      SELECT nextval('p2p_receipt_number_seq') AS nextval
    `;
    return `ASR-${String(nextval).padStart(6, "0")}`;
  }

  /**
   * The payee confirms a payment reported as made outside Assist. Only now does
   * it settle and score — before this it was the payer's unverified claim. The
   * payee is either the authenticated obligee (in-app) or someone holding the
   * confirmation token (an off-platform landlord tapping the WhatsApp link).
   */
  async confirmRepayment(input: { repaymentId: string; userId?: string; token?: string }) {
    const repayment = await this.prisma.p2PRepayment.findUnique({
      where: { id: input.repaymentId },
      include: { agreement: true }
    });
    if (!repayment) {
      throw new NotFoundException("Payment not found.");
    }
    this.assertRepaymentActor(repayment, input);

    if (repayment.confirmation === "CONFIRMED") {
      // Idempotent: tapping the link twice is fine.
      return { repayment: this.toPublicRepayment(repayment), nextStep: "ALREADY_CONFIRMED" };
    }
    if (repayment.confirmation !== "PENDING") {
      throw new ConflictException("This payment is not awaiting confirmation.");
    }

    // Backstop against confirming a duplicate report: if the obligation is
    // already fully settled (e.g. the payee confirmed another payment for the
    // same rent), there is nothing left for this one to apply. Reject rather than
    // confirm a no-op — settlePayment would otherwise record a CONFIRMED payment
    // that settled nothing, which reads as a lost payment to both parties.
    const outstanding = Number(repayment.agreement.totalRepayable) - Number(repayment.agreement.repaidTotal);
    if (outstanding <= 0) {
      throw new ConflictException(
        "This agreement is already fully settled, so this payment can't be applied. If it was a separate overpayment, please resolve it directly with the other party."
      );
    }

    const confirmed = await this.prisma.p2PRepayment.update({
      where: { id: repayment.id },
      data: { confirmation: "CONFIRMED", confirmedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: input.userId ?? repayment.agreement.lenderId,
      action: "P2P_REPAYMENT_CONFIRMED",
      targetType: "P2PRepayment",
      targetId: repayment.id,
      metadata: { agreementId: repayment.agreementId, viaToken: Boolean(input.token), amount: Number(repayment.amount) }
    });

    await this.notificationsService.create({
      userId: repayment.agreement.borrowerId,
      type: "SYSTEM",
      title: "Payment confirmed",
      body: `Your payment of NGN ${Number(repayment.amount).toLocaleString()} was confirmed. It now counts toward your Assist trust record.`,
      metadata: { agreementId: repayment.agreementId }
    });

    const result = await this.settlePayment(repayment.id);
    return { ...result, repayment: this.toPublicRepayment(confirmed), nextStep: result.nextStep };
  }

  /** The payee disputes a reported payment. It settles nothing and scores nothing. */
  async disputeRepayment(input: { repaymentId: string; userId?: string; token?: string }) {
    const repayment = await this.prisma.p2PRepayment.findUnique({
      where: { id: input.repaymentId },
      include: { agreement: true }
    });
    if (!repayment) {
      throw new NotFoundException("Payment not found.");
    }
    this.assertRepaymentActor(repayment, input);
    if (repayment.confirmation !== "PENDING") {
      throw new ConflictException("Only a payment still awaiting confirmation can be disputed.");
    }

    const disputed = await this.prisma.p2PRepayment.update({
      where: { id: repayment.id },
      data: { confirmation: "DISPUTED", disputedAt: new Date() }
    });

    await this.auditService.record({
      actorUserId: input.userId ?? repayment.agreement.lenderId,
      action: "P2P_REPAYMENT_DISPUTED",
      targetType: "P2PRepayment",
      targetId: repayment.id,
      metadata: { agreementId: repayment.agreementId, viaToken: Boolean(input.token), amount: Number(repayment.amount) }
    });

    await this.notificationsService.create({
      userId: repayment.agreement.borrowerId,
      type: "SYSTEM",
      title: "Payment disputed",
      body: `The ${specFor(repayment.agreement.agreementType).obligeeLabel.toLowerCase()} says they did not receive your reported payment of NGN ${Number(
        repayment.amount
      ).toLocaleString()}. Please follow up with them.`,
      metadata: { agreementId: repayment.agreementId }
    });

    return { repayment: this.toPublicRepayment(disputed), nextStep: "REPAYMENT_DISPUTED" };
  }

  private assertRepaymentActor(
    repayment: { confirmationToken: string | null; agreement: { lenderId: string } },
    input: { userId?: string; token?: string }
  ) {
    const isPayee = Boolean(input.userId && input.userId === repayment.agreement.lenderId);
    const hasToken = Boolean(
      input.token && repayment.confirmationToken && input.token === repayment.confirmationToken
    );
    if (!isPayee && !hasToken) {
      throw new ForbiddenException("Only the payee can confirm or dispute this payment.");
    }
  }

  /**
   * Public, unauthenticated receipt for a token link — what an off-platform
   * landlord sees when they tap the WhatsApp message. Read-only and minimal: the
   * amount, who paid, what for, and the confirm/dispute affordance.
   */
  async publicReceipt(repaymentId: string, token: string) {
    const repayment = await this.prisma.p2PRepayment.findUnique({
      where: { id: repaymentId },
      include: {
        agreement: {
          include: {
            lender: { select: { firstName: true, lastName: true } },
            borrower: { select: { firstName: true, lastName: true } }
          }
        }
      }
    });
    if (!repayment || !repayment.confirmationToken || repayment.confirmationToken !== token) {
      throw new NotFoundException("Receipt not found.");
    }
    const agreement = repayment.agreement;
    const spec = specFor(agreement.agreementType);
    return {
      receiptNumber: repayment.receiptNumber,
      amount: Number(repayment.amount),
      method: repayment.method,
      confirmation: repayment.confirmation,
      paidAt: repayment.paidAt.toISOString(),
      payerReference: repayment.payerReference,
      payerName: `${agreement.borrower.firstName} ${agreement.borrower.lastName}`.replace(/\s+\(invited\)$/, ""),
      payeeName: `${agreement.lender.firstName} ${agreement.lender.lastName}`,
      payerRole: spec.obligorLabel,
      payeeRole: spec.obligeeLabel,
      agreementType: agreement.agreementType,
      documentTitle: spec.documentTitle,
      subjectReference: agreement.subjectReference,
      canConfirm: repayment.confirmation === "PENDING"
    };
  }

  /**
   * Allocates a payment across the schedule, oldest obligation first, and
   * freezes each cleared period's on-time verdict.
   *
   * Oldest-first matters: a tenant behind on year one who sends a year's rent is
   * clearing the arrears, not pre-paying year two, and the record should say so.
   * `settledOnTime` is stamped at settlement rather than derived later from
   * paidAt vs dueAt, so renegotiating a future due date can never silently
   * rewrite history that has already been scored.
   */
  private async applyPaymentToSchedule(agreementId: string, amount: number, paidAt: Date) {
    const periods = await this.prisma.p2PSchedulePeriod.findMany({
      where: { agreementId, status: { in: ["DUE", "LATE"] } },
      orderBy: { sequence: "asc" }
    });

    const appliedTo: { id: string; sequence: number }[] = [];
    const completed: { sequence: number; settledOnTime: boolean; amountDue: number }[] = [];
    let remaining = amount;

    for (const period of periods) {
      if (remaining <= 0) break;
      const outstanding = Number(period.amountDue) - Number(period.amountPaid);
      if (outstanding <= 0) continue;

      const applied = Math.min(remaining, outstanding);
      remaining -= applied;
      const nextPaid = Number(period.amountPaid) + applied;
      const isCleared = nextPaid >= Number(period.amountDue);
      const onTime = paidAt.getTime() <= period.dueAt.getTime();

      await this.prisma.p2PSchedulePeriod.update({
        where: { id: period.id },
        data: {
          amountPaid: nextPaid,
          ...(isCleared
            ? { status: onTime ? "PAID" : "LATE", paidAt, settledOnTime: onTime }
            : // A part-payment doesn't clear the period; it stays open, and only
              // goes LATE once its own due date has actually passed.
              { status: paidAt.getTime() > period.dueAt.getTime() ? "LATE" : "DUE" })
        }
      });

      appliedTo.push({ id: period.id, sequence: period.sequence });
      if (isCleared) {
        completed.push({ sequence: period.sequence, settledOnTime: onTime, amountDue: Number(period.amountDue) });
      }
    }

    // `appliedTotal` is what the schedule could actually absorb — which is at
    // most the outstanding balance. Callers credit repaidTotal by THIS, never the
    // raw payment amount, so repaidTotal can never exceed totalRepayable even if
    // two payments are confirmed against the same obligation.
    return { appliedTo, completed, appliedTotal: amount - remaining };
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

    // Flag every period that has passed its due date unpaid. On a scheduled
    // agreement this is the meaningful judgement: a tenant who misses year one
    // has a missed period on record from that day, without waiting for the whole
    // tenancy to end.
    const now = new Date();
    const overduePeriods = await this.prisma.p2PSchedulePeriod.findMany({
      where: { agreementId, status: { in: ["DUE", "LATE"] }, dueAt: { lt: now } }
    });
    if (overduePeriods.length > 0) {
      await this.prisma.p2PSchedulePeriod.updateMany({
        where: { id: { in: overduePeriods.map((period) => period.id) } },
        data: { status: "MISSED" }
      });
    }

    // The agreement itself only defaults once its final due date has passed with
    // a balance outstanding — an early missed period is a black mark, not the
    // end of the contract, and the obligor can still recover it.
    if (agreement.dueAt.getTime() > now.getTime()) {
      return { agreement: this.toPublicAgreement(agreement), missedPeriods: overduePeriods.length };
    }

    const updated = await this.prisma.p2PAgreement.update({
      where: { id: agreementId },
      data: { status: "DEFAULTED", defaultedAt: now }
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

    const [lender, borrower, repayments, periods] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: agreement.lenderId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.user.findUnique({ where: { id: agreement.borrowerId }, select: { firstName: true, lastName: true, email: true } }),
      this.prisma.p2PRepayment.findMany({ where: { agreementId }, orderBy: { paidAt: "desc" } }),
      this.prisma.p2PSchedulePeriod.findMany({ where: { agreementId }, orderBy: { sequence: "asc" } })
    ]);

    return {
      agreement: this.toPublicAgreement(agreement),
      lenderName: lender ? `${lender.firstName} ${lender.lastName}` : agreement.lenderId,
      lenderEmail: lender?.email ?? null,
      borrowerName: borrower ? `${borrower.firstName} ${borrower.lastName}` : agreement.borrowerId,
      borrowerEmail: borrower?.email ?? null,
      schedule: periods.map((period) => this.toPublicPeriod(period)),
      repayments: repayments.map((repayment) => this.toPublicRepayment(repayment))
    };
  }

  private toPublicRepayment(repayment: {
    id: string;
    amount: unknown;
    method?: P2PPaymentMethod;
    confirmation?: P2PPaymentConfirmation;
    receiptNumber?: string | null;
    payerReference?: string | null;
    confirmedAt?: Date | null;
    disputedAt?: Date | null;
    paidAt: Date;
  }) {
    return {
      id: repayment.id,
      amount: Number(repayment.amount),
      method: repayment.method ?? "WALLET",
      confirmation: repayment.confirmation ?? "WITNESSED",
      receiptNumber: repayment.receiptNumber ?? null,
      payerReference: repayment.payerReference ?? null,
      confirmedAt: repayment.confirmedAt?.toISOString() ?? null,
      disputedAt: repayment.disputedAt?.toISOString() ?? null,
      paidAt: repayment.paidAt.toISOString()
    };
  }

  private toPublicPeriod(period: {
    id: string;
    sequence: number;
    amountDue: unknown;
    amountPaid: unknown;
    dueAt: Date;
    periodStart: Date;
    periodEnd: Date;
    status: string;
    paidAt: Date | null;
    settledOnTime: boolean | null;
  }) {
    return {
      id: period.id,
      sequence: period.sequence,
      amountDue: Number(period.amountDue),
      amountPaid: Number(period.amountPaid),
      outstanding: Number(period.amountDue) - Number(period.amountPaid),
      dueAt: period.dueAt.toISOString(),
      periodStart: period.periodStart.toISOString(),
      periodEnd: period.periodEnd.toISOString(),
      status: period.status,
      paidAt: period.paidAt?.toISOString() ?? null,
      settledOnTime: period.settledOnTime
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
        agreementType: agreement.agreementType,
        subjectReference: agreement.subjectReference,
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
      // If no password provided, create a temporary one they'll reset on first login
      const passwordHash = dto.password
        ? await bcrypt.hash(dto.password, 12)
        : await bcrypt.hash(`temp-${randomUUID().slice(0, 16)}`, 12);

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
            passwordHash,
            isPlaceholder: false,
            invitedAt: null
          },
          select: { id: true }
        })
      ).id;
    } else if (agreement.borrower.email !== email || agreement.borrower.phone !== dto.phone) {
      throw new ConflictException("Use the email and phone number already attached to this Assist account.");
    }

    // As in respond(): only a loan needs a wallet to exist at acceptance time.
    if (specFor(agreement.agreementType).disbursesOnAcceptance) {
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
    agreementType?: string;
    lenderId: string;
    borrowerId: string;
    principalAmount: unknown;
    interestEnabled?: boolean;
    interestAmount: unknown;
    totalRepayable: unknown;
    repaidTotal: unknown;
    subjectReference?: string | null;
    depositAmount?: unknown;
    scheduleFrequency?: string;
    periodCount?: number;
    startAt?: Date | null;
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
    requireDirectDebit: boolean;
    whatsappInviteSentAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: agreement.id,
      agreementType: agreement.agreementType ?? "LENDING",
      lenderId: agreement.lenderId,
      borrowerId: agreement.borrowerId,
      principalAmount: Number(agreement.principalAmount),
      interestEnabled: agreement.interestEnabled ?? Number(agreement.interestAmount) > 0,
      interestAmount: Number(agreement.interestAmount),
      totalRepayable: Number(agreement.totalRepayable),
      repaidTotal: Number(agreement.repaidTotal),
      outstanding: Number(agreement.totalRepayable) - Number(agreement.repaidTotal),
      subjectReference: agreement.subjectReference ?? null,
      depositAmount: agreement.depositAmount == null ? null : Number(agreement.depositAmount),
      scheduleFrequency: agreement.scheduleFrequency ?? "ONE_OFF",
      periodCount: agreement.periodCount ?? 1,
      startAt: agreement.startAt?.toISOString() ?? null,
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
      requireDirectDebit: agreement.requireDirectDebit,
      whatsappInviteSentAt: agreement.whatsappInviteSentAt?.toISOString() ?? null,
      createdAt: agreement.createdAt.toISOString()
    };
  }

  private hashAgreementDocument(body: string) {
    return createHash("sha256").update(body, "utf8").digest("hex");
  }
}
