import { createHash, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { countryLabel } from "../../common/country";
import type { Prisma, TradeCreditAgreementStatus } from "@prisma/client";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { BusinessContextService } from "../business/business-context.service";
import { CustomersService } from "../customers/customers.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { AcceptPublicTradeCreditAgreementDto } from "./dto/accept-public-trade-credit-agreement.dto";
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
    private readonly businessContext: BusinessContextService,
    private readonly customersService: CustomersService,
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

    // Calculate payment history for risk indicators
    const agreements = await this.prisma.tradeCreditAgreement.findMany({
      where: { buyerId: buyer.id },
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
      buyerName: `${buyer.firstName} ${buyer.lastName}`,
      verificationLevel: buyer.verificationLevel,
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

  async propose(actorUserId: string, dto: CreateTradeCreditAgreementDto) {
    // The business is the supplier. When a branch staff member issues credit,
    // the agreement belongs to the owner (the business identity the customer
    // sees) and is attributed to the staff's branch; the actual actor is kept
    // only in the audit trail.
    const scope = await this.businessContext.resolveOwnerScope(actorUserId);
    const supplierId = scope.ownerId;
    const branchId = scope.branchId;
    const context = await this.businessContext.resolve(actorUserId);
    const isStaff = Boolean(context && !context.isOwner);
    const buyerEmail = dto.buyerEmail?.trim().toLowerCase() || null;
    if (!buyerEmail && !dto.buyerPhone) {
      throw new BadRequestException("Add either the buyer's Assist email or their phone number.");
    }
    const buyerByEmail = buyerEmail
      ? await this.prisma.user.findUnique({
          where: { email: buyerEmail },
          select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
        })
      : null;

    let buyer = buyerByEmail;
    if (!buyer && dto.buyerPhone) {
      buyer = await this.prisma.user.findUnique({
        where: { phone: dto.buyerPhone },
        select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
      });
    }

    // Most debtors are not on Assist yet. Instead of rejecting the debt,
    // create an invited placeholder account: the supplier can document and
    // chase the debt immediately, and the debtor's history is waiting for
    // them if they ever register with this email or phone.
    if (!buyer) {
      if (!dto.buyerPhone) {
        throw new BadRequestException(
          "This customer isn't on Assist yet. Add their phone number to record the agreement."
        );
      }
      const nameParts = (dto.buyerName ?? "").trim().split(/\s+/).filter(Boolean);
      const fallbackName = buyerEmail?.split("@")[0] ?? dto.buyerPhone;
      const firstName = nameParts[0] ?? fallbackName;
      const lastName = nameParts.slice(1).join(" ") || "(invited)";
      const placeholderEmail = buyerEmail ?? `phone-${dto.buyerPhone.replace(/\D/g, "")}-${randomUUID()}@placeholder.assist.local`;
      const invited = await this.prisma.user.create({
        data: {
          email: placeholderEmail,
          phone: dto.buyerPhone,
          firstName,
          lastName,
          // Not a bcrypt hash, so no password can ever match it — the
          // account is unusable until claimed through registration.
          passwordHash: `invited-${randomUUID()}`,
          isPlaceholder: true,
          invitedAt: new Date()
        },
        select: { id: true, firstName: true, lastName: true, isPlaceholder: true }
      });
      buyer = invited;
    }
    if (buyer.id === supplierId) {
      throw new BadRequestException("You cannot propose an agreement with yourself.");
    }

    const dueAt = new Date(dto.dueAt);
    if (dueAt.getTime() <= Date.now()) {
      throw new BadRequestException("Due date must be in the future.");
    }

    const supplier = await this.prisma.user.findUnique({
      where: { id: supplierId },
      select: {
        firstName: true,
        lastName: true,
        businessProfile: { select: { businessName: true } }
      }
    });
    if (!supplier) {
      throw new NotFoundException("Supplier not found.");
    }

    // Stores supplier intent/channel preference only. The actual WhatsApp
    // message is sent by the supplier or a real provider, never by this stub.
    const buyerWhatsappOptIn = Boolean(dto.buyerPhone && (dto.buyerWhatsappOptIn || buyer.isPlaceholder));
    const agreementType = dto.agreementType ?? "GOODS";
    const governingLawCountry = dto.governingLawCountry?.trim().toUpperCase() || "NG";
    const documentTitle = `${agreementType === "SERVICE" ? "Service Trade Credit" : "Trade Credit"} Agreement`;
    const generatedDocumentBody =
      dto.agreementDocumentBody?.trim() ||
      this.buildTradeCreditAgreementDocument({
        title: documentTitle,
        supplierName: supplier.businessProfile?.businessName ?? `${supplier.firstName} ${supplier.lastName}`,
        buyerName: `${buyer.firstName} ${buyer.lastName}`.replace(/\s+\(invited\)$/, ""),
        goodsDescription: dto.goodsDescription.trim(),
        creditAmount: dto.creditAmount,
        dueAt,
        agreementType,
        slaSummary: dto.slaSummary?.trim() || null,
        governingLawCountry
      });
    const documentHash = this.hashAgreementDocument(generatedDocumentBody);

    // A branch staff proposing above their branch's credit limit is parked for
    // owner approval — the buyer isn't notified until the owner signs off.
    let pendingApproval = false;
    if (isStaff && branchId) {
      const branch = await this.prisma.businessBranch.findUnique({
        where: { id: branchId },
        select: { creditLimit: true }
      });
      if (branch?.creditLimit != null && dto.creditAmount > Number(branch.creditLimit)) {
        pendingApproval = true;
      }
    }

    const requireDirectDebit = Boolean(dto.requireDirectDebit);
    const agreement = await this.prisma.tradeCreditAgreement.create({
      data: {
        supplierId,
        branchId,
        pendingApproval,
        buyerId: buyer.id,
        goodsDescription: dto.goodsDescription.trim(),
        creditAmount: dto.creditAmount,
        dueAt,
        agreementType,
        slaSummary: dto.slaSummary?.trim() || null,
        governingLawCountry,
        agreementDocumentTitle: documentTitle,
        agreementDocumentBody: generatedDocumentBody,
        agreementDocumentHash: documentHash,
        invoiceDocumentId: dto.invoiceDocumentId?.trim() || null,
        buyerPhone: dto.buyerPhone,
        buyerWhatsappOptIn,
        requireDirectDebit
      }
    });

    await this.auditService.record({
      actorUserId: actorUserId,
      action: "TRADE_CREDIT_AGREEMENT_PROPOSED",
      targetType: "TradeCreditAgreement",
      targetId: agreement.id,
      metadata: { buyerId: buyer.id, creditAmount: dto.creditAmount, branchId }
    });

    // Every issued credit silently grows the business's (owner's) customer
    // book, attributed to the issuing branch.
    if (dto.buyerPhone) {
      await this.customersService.recordTouchpoint(
        supplierId,
        {
          name: dto.buyerName ?? `${buyer.firstName} ${buyer.lastName}`,
          phone: dto.buyerPhone,
          email: buyerEmail ?? undefined,
          source: "TRADE_CREDIT"
        },
        branchId
      );
    }

    if (pendingApproval) {
      // Ask the owner to approve; the buyer stays unaware until then.
      await this.notificationsService.create({
        userId: supplierId,
        type: "SYSTEM",
        title: "Staff credit needs your approval",
        body: `A branch proposed ${agreementType === "SERVICE" ? "service trade credit" : "trade credit"} of NGN ${dto.creditAmount.toLocaleString()} — above the branch limit. Review and approve or decline it.`,
        metadata: { agreementId: agreement.id, needsApproval: true }
      });
    } else {
      await this.notificationsService.create({
        userId: buyer.id,
        type: "SYSTEM",
        title: "New trade credit agreement proposed",
        body: `You've been asked to review a ${agreementType === "SERVICE" ? "service trade credit" : "trade credit"} agreement for NGN ${dto.creditAmount.toLocaleString()}, repayable by ${dueAt.toLocaleDateString()}.`,
        metadata: { agreementId: agreement.id }
      });
    }

    return {
      agreement: this.toPublicAgreement(agreement),
      nextStep: pendingApproval ? "AWAIT_OWNER_APPROVAL" : "AWAIT_BUYER_RESPONSE"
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
    if (agreement.pendingApproval) {
      throw new ConflictException("This agreement is still awaiting the business owner's approval.");
    }

    // Check if supplier requires direct debit (bank link) before accepting
    if (dto.status === "ACCEPTED" && agreement.requireDirectDebit) {
      const bankLink = await this.prisma.userBankLink.findUnique({
        where: { userId: buyerId }
      });
      if (!bankLink || bankLink.status !== "VERIFIED") {
        const updated = await this.prisma.tradeCreditAgreement.update({
          where: { id: agreementId },
          data: {
            acceptedAt: new Date(),
            acceptedDocumentHash: agreement.agreementDocumentHash,
            respondedAt: new Date()
          }
        });
        return { agreement: this.toPublicAgreement(updated), nextStep: "BUYER_BANK_LINK_REQUIRED" };
      }
    }

    const nextStatus = dto.status === "ACCEPTED" ? "ACTIVE" : "DECLINED";
    const acceptedAt = dto.status === "ACCEPTED" ? new Date() : null;
    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: {
        status: nextStatus,
        respondedAt: new Date(),
        ...(acceptedAt
          ? {
              acceptedAt,
              acceptedDocumentHash: agreement.agreementDocumentHash
            }
          : {})
      }
    });

    await this.auditService.record({
      actorUserId: buyerId,
      action: dto.status === "ACCEPTED" ? "TRADE_CREDIT_AGREEMENT_ACCEPTED" : "TRADE_CREDIT_AGREEMENT_DECLINED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata:
        dto.status === "ACCEPTED"
          ? { documentHash: agreement.agreementDocumentHash, agreementVersion: agreement.agreementVersion }
          : {}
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

  /**
   * Authorises an action on an agreement's supplier side. The business owner
   * qualifies; so does a staff member of that business — but only for their own
   * branch's agreements.
   */
  private async assertActingSupplier(
    agreement: { supplierId: string; branchId: string | null },
    actorUserId: string
  ) {
    const context = await this.businessContext.resolve(actorUserId);
    const ownerId = context?.ownerId ?? actorUserId;
    if (agreement.supplierId !== ownerId) {
      throw new ForbiddenException("Only the supplier can perform this action.");
    }
    if (context && !context.isOwner && agreement.branchId && agreement.branchId !== context.branchId) {
      throw new ForbiddenException("This agreement belongs to another branch.");
    }
  }

  async cancel(agreementId: string, supplierId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    await this.assertActingSupplier(agreement, supplierId);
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
      // Provider side: the supplier earns for completing a deal they extended.
      await this.assistScoreService.recordEvent({
        userId: agreement.supplierId,
        eventType: "DEAL_COMPLETED",
        points: 25,
        metadata: { agreementId, kind: "TRADE_CREDIT_DEAL_COMPLETED", role: "PROVIDER" }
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

  /**
   * Supplier records a repayment received outside the platform — cash or a
   * transfer into the business's own bank account, which is how debtors
   * actually pay in this model. No wallet funds move; the repayment row has
   * no wallet transaction. When Mono bank-linking lands, matched inbound
   * transfers will drive this same path automatically.
   */
  async recordOfflineRepayment(agreementId: string, supplierId: string, dto: MakeTradeCreditRepaymentDto) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    await this.assertActingSupplier(agreement, supplierId);
    // PROPOSED is allowed: invited debtors often never tap "accept" — paying
    // against the record is acceptance in practice, so a payment activates
    // the agreement. The buyer is notified either way and can dispute.
    if (agreement.status !== "ACTIVE" && agreement.status !== "DEFAULTED" && agreement.status !== "PROPOSED") {
      throw new ConflictException("Payments can only be recorded on open agreements.");
    }

    const existing = await this.prisma.tradeCreditRepayment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey }
    });
    if (existing) {
      const current = await this.getAgreementOrThrow(agreementId);
      return { agreement: this.toPublicAgreement(current), nextStep: "REPAYMENT_RECORDED" as const };
    }

    const outstanding = Number(agreement.creditAmount) - Number(agreement.repaidTotal);
    if (dto.amount > outstanding) {
      throw new BadRequestException(
        `Recorded amount exceeds the outstanding balance of NGN ${outstanding.toLocaleString()}.`
      );
    }

    await this.prisma.tradeCreditRepayment.create({
      data: {
        agreementId,
        amount: dto.amount,
        walletTransactionId: null,
        idempotencyKey: dto.idempotencyKey
      }
    });

    const nextRepaidTotal = Number(agreement.repaidTotal) + dto.amount;
    const isFullyRepaid = nextRepaidTotal >= Number(agreement.creditAmount);

    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: {
        repaidTotal: nextRepaidTotal,
        ...(isFullyRepaid
          ? { status: "COMPLETED", completedAt: new Date() }
          : agreement.status === "PROPOSED"
            ? { status: "ACTIVE", respondedAt: new Date() }
            : {})
      }
    });

    await this.auditService.record({
      actorUserId: supplierId,
      action: "TRADE_CREDIT_REPAYMENT_MADE",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: {
        amount: dto.amount,
        repaidTotal: nextRepaidTotal,
        channel: "OFFLINE",
        recordedBy: "SUPPLIER",
        activatedByPayment: agreement.status === "PROPOSED"
      }
    });

    if (isFullyRepaid) {
      await this.auditService.record({
        actorUserId: supplierId,
        action: "TRADE_CREDIT_AGREEMENT_COMPLETED",
        targetType: "TradeCreditAgreement",
        targetId: agreementId,
        metadata: { channel: "OFFLINE" }
      });

      const repaidOnTime = agreement.dueAt.getTime() >= Date.now() && agreement.status !== "DEFAULTED";
      await this.assistScoreService.recordEvent({
        userId: agreement.buyerId,
        eventType: "ON_TIME_PAYMENT",
        points: repaidOnTime ? 5 : 2,
        metadata: { agreementId, kind: "TRADE_CREDIT_REPAID", repaidOnTime, creditAmount: Number(agreement.creditAmount) }
      });
      // Provider side: the supplier earns for completing a deal they extended.
      await this.assistScoreService.recordEvent({
        userId: agreement.supplierId,
        eventType: "DEAL_COMPLETED",
        points: 25,
        metadata: { agreementId, kind: "TRADE_CREDIT_DEAL_COMPLETED", role: "PROVIDER" }
      });
    }

    // The buyer sees what the supplier recorded, so a wrong entry can be
    // disputed instead of silently rewriting their debt history.
    await this.notificationsService.create({
      userId: agreement.buyerId,
      type: "SYSTEM",
      title: isFullyRepaid ? "Debt settled" : "Payment recorded",
      body: `Your supplier recorded a payment of NGN ${dto.amount.toLocaleString()} for ${agreement.goodsDescription}${
        isFullyRepaid ? " — the agreement is now fully settled." : "."
      } If this looks wrong, file a report.`,
      metadata: { agreementId }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: isFullyRepaid ? ("AGREEMENT_COMPLETED" as const) : ("REPAYMENT_RECORDED" as const)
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

  /**
   * Logs a supplier-initiated payment reminder (the mobile debtor book sends
   * the actual message over WhatsApp client-side). Stamping reminderSentAt
   * turns each nudge into recorded collection history, and the buyer gets an
   * in-app notification so the reminder exists on-platform too.
   */
  async logManualReminder(agreementId: string, userId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    await this.assertActingSupplier(agreement, userId);
    if (agreement.status !== "ACTIVE" && agreement.status !== "DEFAULTED" && agreement.status !== "PROPOSED") {
      throw new BadRequestException("Reminders can only be sent for open agreements.");
    }

    const remindedAt = new Date();
    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { reminderSentAt: remindedAt }
    });

    const outstanding = Number(agreement.creditAmount) - Number(agreement.repaidTotal);
    await this.notificationsService.create({
      userId: agreement.buyerId,
      type: "SYSTEM",
      title: "Payment reminder",
      body: `Your supplier sent a reminder: NGN ${outstanding.toLocaleString()} is outstanding for ${agreement.goodsDescription}.`,
      metadata: { agreementId: agreement.id }
    });
    await this.auditService.record({
      actorUserId: userId,
      action: "TRADE_CREDIT_REMINDER_SENT",
      targetType: "TradeCreditAgreement",
      targetId: agreement.id,
      metadata: { buyerId: agreement.buyerId, outstanding, channel: "WHATSAPP" }
    });

    return { agreement: this.toPublicAgreement(updated), nextStep: "REMINDER_LOGGED" as const };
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
    // A business's agreements belong to the owner. Staff see their branch's
    // agreements; the owner sees every branch's. Everyone also sees agreements
    // where they are the buyer.
    const context = await this.businessContext.resolve(userId);
    const supplierWhere =
      context && !context.isOwner
        ? { supplierId: context.ownerId, branchId: context.branchId }
        : { supplierId: context?.ownerId ?? userId };
    const agreements = await this.prisma.tradeCreditAgreement.findMany({
      where: { OR: [supplierWhere, { buyerId: userId }] },
      orderBy: { createdAt: "desc" },
      include: {
        buyer: { select: { firstName: true, lastName: true } },
        supplier: { select: { firstName: true, lastName: true } }
      }
    });

    // Party names are already visible to both sides via detail(); including
    // them here lets clients group agreements by counterparty (debtor view).
    return {
      agreements: agreements.map((agreement) => ({
        ...this.toPublicAgreement(agreement),
        buyerName: `${agreement.buyer.firstName} ${agreement.buyer.lastName}`,
        supplierName: `${agreement.supplier.firstName} ${agreement.supplier.lastName}`
      }))
    };
  }

  /** Trade credit a branch staff proposed above the branch limit, awaiting the owner. */
  async listPendingApprovals(userId: string) {
    const context = await this.businessContext.resolve(userId);
    if (!context || !context.isOwner) {
      throw new ForbiddenException("Only the business owner can review approvals.");
    }
    const agreements = await this.prisma.tradeCreditAgreement.findMany({
      where: { supplierId: context.ownerId, pendingApproval: true },
      orderBy: { createdAt: "desc" },
      include: {
        buyer: { select: { firstName: true, lastName: true } },
        supplier: { select: { firstName: true, lastName: true } }
      }
    });
    return {
      agreements: agreements.map((agreement) => ({
        ...this.toPublicAgreement(agreement),
        buyerName: `${agreement.buyer.firstName} ${agreement.buyer.lastName}`,
        supplierName: `${agreement.supplier.firstName} ${agreement.supplier.lastName}`
      }))
    };
  }

  private async assertOwnerOfPending(agreementId: string, userId: string) {
    const agreement = await this.getAgreementOrThrow(agreementId);
    const context = await this.businessContext.resolve(userId);
    if (!context || !context.isOwner || agreement.supplierId !== context.ownerId) {
      throw new ForbiddenException("Only the business owner can decide this approval.");
    }
    if (!agreement.pendingApproval) {
      throw new ConflictException("This agreement is not awaiting approval.");
    }
    return agreement;
  }

  async approvePendingAgreement(agreementId: string, userId: string) {
    const agreement = await this.assertOwnerOfPending(agreementId, userId);
    const approved = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { pendingApproval: false, approvedAt: new Date() }
    });
    await this.auditService.record({
      actorUserId: userId,
      action: "TRADE_CREDIT_APPROVAL_GRANTED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: { creditAmount: Number(agreement.creditAmount), branchId: agreement.branchId }
    });
    // Now the buyer is looped in, exactly as a normal proposal.
    await this.notificationsService.create({
      userId: agreement.buyerId,
      type: "SYSTEM",
      title: "New trade credit agreement proposed",
      body: `You've been asked to review a trade credit agreement for NGN ${Number(agreement.creditAmount).toLocaleString()}.`,
      metadata: { agreementId }
    });
    return { agreement: this.toPublicAgreement(approved), nextStep: "AWAIT_BUYER_RESPONSE" };
  }

  async rejectPendingAgreement(agreementId: string, userId: string) {
    const agreement = await this.assertOwnerOfPending(agreementId, userId);
    const rejected = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: { pendingApproval: false, status: "CANCELLED" }
    });
    await this.auditService.record({
      actorUserId: userId,
      action: "TRADE_CREDIT_APPROVAL_REJECTED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: { creditAmount: Number(agreement.creditAmount), branchId: agreement.branchId }
    });
    return { agreement: this.toPublicAgreement(rejected), nextStep: "REJECTED" };
  }

  /**
   * Share-link view for the WhatsApp invite (docs/55): lets an invited
   * debtor review the record without an account. The agreement id is an
   * unguessable cuid acting as the link token. Exposes no contact details —
   * only what the debtor already knows from the trade itself, plus whether
   * their record is still unclaimed.
   */
  async publicView(agreementId: string) {
    const agreement = await this.prisma.tradeCreditAgreement.findUnique({
      where: { id: agreementId },
      include: {
        supplier: {
          select: {
            firstName: true,
            lastName: true,
            businessProfile: { select: { businessName: true, verifiedAt: true } }
          }
        },
        buyer: { select: { firstName: true, isPlaceholder: true } },
        repayments: { orderBy: { paidAt: "desc" }, select: { id: true, amount: true, paidAt: true } }
      }
    });
    if (!agreement) {
      throw new NotFoundException("Agreement not found.");
    }

    return {
      agreement: {
        id: agreement.id,
        businessName:
          agreement.supplier.businessProfile?.businessName ??
          `${agreement.supplier.firstName} ${agreement.supplier.lastName}`,
        businessVerified: Boolean(agreement.supplier.businessProfile?.verifiedAt),
        buyerFirstName: agreement.buyer.firstName,
        buyerOnAssist: !agreement.buyer.isPlaceholder,
        goodsDescription: agreement.goodsDescription,
        agreementType: agreement.agreementType,
        slaSummary: agreement.slaSummary,
        governingLawCountry: agreement.governingLawCountry,
        agreementDocumentTitle: agreement.agreementDocumentTitle,
        agreementDocumentBody: agreement.agreementDocumentBody,
        agreementDocumentHash: agreement.agreementDocumentHash,
        agreementVersion: agreement.agreementVersion,
        acceptedDocumentHash: agreement.acceptedDocumentHash,
        acceptedAt: agreement.acceptedAt?.toISOString() ?? null,
        creditAmount: Number(agreement.creditAmount),
        repaidTotal: Number(agreement.repaidTotal),
        outstanding: Number(agreement.creditAmount) - Number(agreement.repaidTotal),
        dueAt: agreement.dueAt.toISOString(),
        status: agreement.status,
        proposedAt: agreement.proposedAt.toISOString(),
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
    dto: AcceptPublicTradeCreditAgreementDto,
    meta: { ip?: string | null; userAgent?: string | null }
  ) {
    const agreement = await this.prisma.tradeCreditAgreement.findUnique({
      where: { id: agreementId },
      include: {
        buyer: {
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
    if (!agreement.agreementDocumentHash || dto.acceptedDocumentHash !== agreement.agreementDocumentHash) {
      throw new ConflictException("The agreement document changed. Refresh the page and review it again.");
    }

    // No signup/login: the customer just confirms. If they typed a name and the
    // buyer is still a placeholder, capture it for the supplier's record — but
    // keep the record a placeholder (no account, no password).
    const actorUserId = agreement.buyerId;
    const typedName = dto.acceptedByName?.trim();
    if (typedName && agreement.buyer.isPlaceholder) {
      const [firstName, ...rest] = typedName.split(/\s+/);
      await this.prisma.user.update({
        where: { id: agreement.buyerId },
        data: {
          firstName: firstName || agreement.buyer.firstName,
          lastName: rest.length ? rest.join(" ") : agreement.buyer.lastName
        }
      });
    }

    const now = new Date();
    const updated = await this.prisma.tradeCreditAgreement.update({
      where: { id: agreementId },
      data: {
        status: "ACTIVE",
        respondedAt: now,
        acceptedAt: now,
        acceptedDocumentHash: agreement.agreementDocumentHash,
        acceptedByIp: meta.ip ?? null,
        acceptedByUserAgent: meta.userAgent ?? null
      }
    });

    await this.auditService.record({
      actorUserId,
      action: "TRADE_CREDIT_AGREEMENT_ACCEPTED",
      targetType: "TradeCreditAgreement",
      targetId: agreementId,
      metadata: {
        source: "PUBLIC_LINK",
        documentHash: agreement.agreementDocumentHash,
        agreementVersion: agreement.agreementVersion,
        acceptedByName: typedName ?? null
      }
    });

    await this.notificationsService.create({
      userId: agreement.supplierId,
      type: "SYSTEM",
      title: "Trade credit agreement accepted",
      body: "The customer accepted your agreement. It is now active.",
      metadata: { agreementId }
    });

    return {
      agreement: this.toPublicAgreement(updated),
      nextStep: "AGREEMENT_ACTIVE"
    };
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
    branchId?: string | null;
    pendingApproval?: boolean;
    buyerId: string;
    goodsDescription: string;
    agreementType?: string;
    slaSummary?: string | null;
    governingLawCountry?: string;
    agreementDocumentTitle?: string | null;
    agreementDocumentBody?: string | null;
    agreementDocumentHash?: string | null;
    agreementVersion?: number;
    invoiceDocumentId?: string | null;
    acceptedDocumentHash?: string | null;
    acceptedAt?: Date | null;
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
    requireDirectDebit: boolean;
    whatsappInviteSentAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: agreement.id,
      supplierId: agreement.supplierId,
      branchId: agreement.branchId ?? null,
      pendingApproval: agreement.pendingApproval ?? false,
      buyerId: agreement.buyerId,
      goodsDescription: agreement.goodsDescription,
      agreementType: agreement.agreementType ?? "GOODS",
      slaSummary: agreement.slaSummary ?? null,
      governingLawCountry: agreement.governingLawCountry ?? "NG",
      agreementDocumentTitle: agreement.agreementDocumentTitle ?? null,
      agreementDocumentBody: agreement.agreementDocumentBody ?? null,
      agreementDocumentHash: agreement.agreementDocumentHash ?? null,
      agreementVersion: agreement.agreementVersion ?? 1,
      invoiceDocumentId: agreement.invoiceDocumentId ?? null,
      acceptedDocumentHash: agreement.acceptedDocumentHash ?? null,
      acceptedAt: agreement.acceptedAt?.toISOString() ?? null,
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
      requireDirectDebit: agreement.requireDirectDebit,
      whatsappInviteSentAt: agreement.whatsappInviteSentAt?.toISOString() ?? null,
      createdAt: agreement.createdAt.toISOString()
    };
  }

  private buildTradeCreditAgreementDocument(input: {
    title: string;
    supplierName: string;
    buyerName: string;
    goodsDescription: string;
    creditAmount: number;
    dueAt: Date;
    agreementType: "GOODS" | "SERVICE";
    slaSummary: string | null;
    governingLawCountry: string;
  }) {
    const amount = `NGN ${input.creditAmount.toLocaleString()}`;
    const dueDate = input.dueAt.toLocaleDateString("en-NG", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    });
    const subjectLabel = input.agreementType === "SERVICE" ? "services" : "goods";
    const country = countryLabel(input.governingLawCountry);
    const isNigeria = input.governingLawCountry.trim().toUpperCase() === "NG";
    const evidenceClause = isNigeria
      ? "Electronic acceptance and records are recognised as admissible evidence under the Evidence Act 2011 (Nigeria)."
      : "Electronic acceptance and records may be relied upon as evidence under applicable local law.";
    const generatedDate = new Date().toLocaleDateString("en-NG", { day: "2-digit", month: "long", year: "numeric" });
    const typeLabel = input.agreementType === "SERVICE" ? "Service Trade Credit" : "Trade Credit";

    const clauses = [
      `SUBJECT\nThe Supplier has supplied, or agreed to supply, the following ${subjectLabel} on credit: ${input.goodsDescription}.`,
      `CREDIT AMOUNT\nThe Buyer acknowledges an outstanding trade credit balance of ${amount}.`,
      `REPAYMENT\nThe Buyer agrees to pay the outstanding balance in full on or before ${dueDate}. Any part-payment recorded on Assist reduces the balance but does not vary the remaining obligation unless both parties agree in writing.`,
      input.agreementType === "SERVICE"
        ? `SERVICE LEVEL\n${input.slaSummary || "The Supplier will deliver the service with reasonable care and skill within the agreed timeline. Any material service issue must be reported promptly so both parties can document resolution steps."}`
        : `DELIVERY AND QUALITY\nAny delivery or quality issue should be raised promptly and documented before the due date.`,
      `ACCEPTANCE\nBy accepting this agreement through the Assist review link, the Buyer confirms the transaction, the payment obligation, and the contact details used for future notices. ${evidenceClause}`,
      `GOVERNING LAW\nThis agreement is governed by the laws of ${country}. Enforceability and remedies depend on applicable law, the available evidence, and the decision of any competent court or dispute-resolution body.`,
      "RECORD INTEGRITY\nAssist stores the accepted document hash so the accepted version can be verified against later edits or disputes."
    ].map((clause, index) => `${index + 1}. ${clause}`);

    return [
      input.title,
      "",
      `This ${typeLabel} Agreement is made under the laws of ${country} and records the trade credit terms agreed between the parties below.`,
      "",
      "PARTIES",
      `Supplier: ${input.supplierName}`,
      `Buyer: ${input.buyerName}`,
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
