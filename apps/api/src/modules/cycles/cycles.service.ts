import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { AdminFeeMode, ContributionCycle, ContributionFrequency, ContributionPayment, EnforcementMode, GroupMember, Payout } from "@prisma/client";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { WalletsService } from "../wallets/wallets.service";
import { PayContributionDto } from "./dto/pay-contribution.dto";
import { ProcessPayoutDto } from "./dto/process-payout.dto";

/**
 * Late fee destination: the platform, mirroring platformFeeAmount.
 * A late fee is a deterrent cost charged to the late payer, not revenue
 * owed to the recipient — it is never added to payoutAmount, only
 * tracked (per-payment on ContributionPayment.lateFeeAmount, and
 * aggregated on ContributionCycle.lateFeeTotalAmount) for audit/reporting,
 * the same way this mock system already "tracks but never moves"
 * platformFeeAmount. Only STANDARD mode charges a late fee; LENIENT does
 * not (per docs/06-ats-and-state-machines.md), and STRICT has no GRACE
 * state for a late-but-in-window payment to occur in.
 */
const LATE_FEE_AMOUNT_NGN = 100;

const ENFORCEMENT_CONFIG: Record<EnforcementMode, { graceHours: number; defaultPoints: number; lateFeeAmount: number }> = {
  LENIENT: { graceHours: 24, defaultPoints: -20, lateFeeAmount: 0 },
  STANDARD: { graceHours: 24, defaultPoints: -40, lateFeeAmount: LATE_FEE_AMOUNT_NGN },
  STRICT: { graceHours: 0, defaultPoints: -60, lateFeeAmount: 0 }
};

// Recovery Framework limits per docs/06-ats-and-state-machines.md.
const MAX_RECOVERY_ATTEMPTS = 3;
const MAX_RECOVERY_WINDOW_DAYS = 30;

type CycleWithRelations = ContributionCycle & {
  recipient: {
    firstName: string;
    lastName: string;
  };
  payments: Array<
    ContributionPayment & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  >;
  payout: Payout | null;
};

type GroupForCycleAmounts = {
  adminFeeAmount: unknown;
  adminFeeEnabled: boolean;
  contributionAmount: unknown;
  members: GroupMember[];
};

@Injectable()
export class CyclesService {
  constructor(
    private readonly assistScoreService: AssistScoreService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService,
    private readonly walletsService: WalletsService
  ) {}

  async listForGroup(groupId: string, userId: string) {
    await this.assertCanViewGroup(groupId, userId);

    const cycles = await this.prisma.contributionCycle.findMany({
      where: { groupId },
      orderBy: { cycleNumber: "asc" },
      include: this.cycleInclude()
    });

    return {
      cycles: cycles.map((cycle) => this.toPublicCycle(cycle))
    };
  }

  async detail(cycleId: string, userId: string) {
    const cycle = await this.getCycleOrThrow(cycleId);
    await this.assertCanViewGroup(cycle.groupId, userId);

    return {
      cycle: this.toPublicCycle(cycle)
    };
  }

  async pay(cycleId: string, userId: string, dto: PayContributionDto) {
    const cycle = await this.getCycleOrThrow(cycleId);

    if (!["COLLECTING", "GRACE", "NEEDS_ATTENTION"].includes(cycle.state)) {
      throw new ConflictException("This cycle is not accepting contributions.");
    }

    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId: cycle.groupId,
          userId
        }
      }
    });
    if (!membership || membership.status !== "ACTIVE") {
      throw new ForbiddenException("Only active group members can pay into this cycle.");
    }

    const existing = await this.prisma.contributionPayment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: { user: { select: { firstName: true, lastName: true } } }
    });
    if (existing) {
      return {
        payment: this.toPublicPayment(existing),
        cycle: this.toPublicCycle(cycle),
        nextStep: cycle.state === "READY_TO_PAY" ? "PROCESS_PAYOUT" : "WAIT_FOR_COLLECTION"
      };
    }

    const existingMemberPayment = await this.prisma.contributionPayment.findUnique({
      where: {
        cycleId_userId: {
          cycleId,
          userId
        }
      },
      include: { user: { select: { firstName: true, lastName: true } } }
    });
    if (existingMemberPayment) {
      throw new ConflictException("Member has already paid for this cycle.");
    }

    const group = await this.prisma.group.findUnique({
      where: { id: cycle.groupId },
      select: { adminFeeAmount: true, adminFeeEnabled: true, contributionAmount: true, enforcementMode: true }
    });
    if (!group) {
      throw new NotFoundException("Group not found.");
    }

    const lateFeeAmount =
      cycle.state === "GRACE" ? ENFORCEMENT_CONFIG[group.enforcementMode].lateFeeAmount : 0;
    const paymentAmount =
      Number(group.contributionAmount) +
      (group.adminFeeEnabled && cycle.cycleNumber === 1 && membership.adminFeeMode === "TOP_UP"
        ? Number(group.adminFeeAmount)
        : 0) +
      lateFeeAmount;

    const balance = await this.walletsService.getBalance(userId);
    if (balance === null) {
      throw new BadRequestException("Create a wallet before paying a contribution.");
    }
    if (balance < paymentAmount) {
      throw new BadRequestException(
        `Insufficient wallet balance. You need NGN ${paymentAmount.toLocaleString()} but have NGN ${balance.toLocaleString()}. Deposit funds and try again.`
      );
    }

    const payment = await this.prisma.contributionPayment.create({
      data: {
        cycleId,
        groupId: cycle.groupId,
        userId,
        amount: paymentAmount,
        lateFeeAmount,
        dueAt: cycle.dueAt,
        paidAt: new Date(),
        status: "PAID",
        walletTransactionId: `mock-wallet-debit-${dto.idempotencyKey}`,
        idempotencyKey: dto.idempotencyKey
      },
      include: { user: { select: { firstName: true, lastName: true } } }
    });

    await this.walletsService.recordTransaction({
      userId,
      type: "DEBIT",
      amount: paymentAmount,
      idempotencyKey: `wallet-${dto.idempotencyKey}`,
      providerReference: payment.walletTransactionId ?? undefined,
      metadata: { cycleId, groupId: cycle.groupId, contributionPaymentId: payment.id },
      enforceBalance: true
    });

    const paidTotal = cycle.payments
      .filter((cyclePayment) => cyclePayment.status === "PAID")
      .reduce((total, cyclePayment) => total + Number(cyclePayment.amount), 0) + paymentAmount;
    const state = paidTotal >= Number(cycle.expectedTotal) ? "READY_TO_PAY" : cycle.state;

    const updatedCycle = await this.prisma.contributionCycle.update({
      where: { id: cycleId },
      data: {
        collectedTotal: paidTotal,
        lateFeeTotalAmount: Number(cycle.lateFeeTotalAmount) + lateFeeAmount,
        state
      },
      include: this.cycleInclude()
    });
    const hasDefault = await this.assistScoreService.hasEvent({
      userId,
      groupId: cycle.groupId,
      cycleId,
      eventType: "DEFAULT"
    });
    const paidOnTime = new Date() <= cycle.dueAt;
    const atsEvent = hasDefault
      ? { eventType: "RECOVERY" as const, points: 8 }
      : paidOnTime
        ? { eventType: "ON_TIME_PAYMENT" as const, points: 12 }
        : { eventType: "PAID_DURING_GRACE" as const, points: 4 };
    await this.assistScoreService.recordEvent({
      userId,
      groupId: cycle.groupId,
      cycleId,
      eventType: atsEvent.eventType,
      points: atsEvent.points,
      metadata: {
        amount: paymentAmount,
        status: "PAID",
        recoveredAfterDefault: hasDefault
      }
    });
    await this.auditService.record({
      actorUserId: userId,
      action: hasDefault ? "RECOVERY_RECORDED" : "CONTRIBUTION_PAID",
      targetType: "ContributionPayment",
      targetId: payment.id,
      metadata: {
        groupId: cycle.groupId,
        cycleId,
        amount: paymentAmount,
        lateFeeAmount,
        atsEventType: atsEvent.eventType
      }
    });
    await this.notificationsService.createFromTemplate({
      userId,
      type: "CONTRIBUTION",
      templateKey: hasDefault ? "RECOVERY_PAYMENT_RECORDED" : "CONTRIBUTION_PAID",
      metadata: {
        groupId: cycle.groupId,
        cycleId,
        paymentId: payment.id
      }
    });

    return {
      payment: this.toPublicPayment(payment),
      cycle: this.toPublicCycle(updatedCycle),
      nextStep: updatedCycle.state === "READY_TO_PAY" ? "PROCESS_PAYOUT" : "WAIT_FOR_COLLECTION"
    };
  }

  async evaluate(cycleId: string, userId: string) {
    const cycle = await this.getCycleOrThrow(cycleId);
    await this.assertGroupAdmin(cycle.groupId, userId);

    if (["READY_TO_PAY", "PAYOUT_PENDING", "PAID", "MEMBER_EXIT_REVIEW"].includes(cycle.state)) {
      return {
        cycle: this.toPublicCycle(cycle),
        recordedEvents: [],
        nextStep: cycle.state === "READY_TO_PAY" ? "PROCESS_PAYOUT" : "WAIT_FOR_COLLECTION"
      };
    }

    const group = await this.prisma.group.findUnique({
      where: { id: cycle.groupId },
      select: { enforcementMode: true, trustTier: true }
    });
    const config = ENFORCEMENT_CONFIG[group?.enforcementMode ?? "STANDARD"];

    const now = new Date();
    if (cycle.state === "COLLECTING" && now <= cycle.dueAt) {
      return {
        cycle: this.toPublicCycle(cycle),
        recordedEvents: [],
        nextStep: "WAIT_FOR_COLLECTION"
      };
    }

    if (cycle.state === "COLLECTING" && config.graceHours > 0) {
      const graceEndsAt = cycle.graceEndsAt ?? this.hoursAfter(cycle.dueAt, config.graceHours);
      const updatedCycle = await this.prisma.contributionCycle.update({
        where: { id: cycleId },
        data: {
          state: "GRACE",
          graceEndsAt
        },
        include: this.cycleInclude()
      });
      await this.auditService.record({
        actorUserId: userId,
        action: "CYCLE_EVALUATED",
        targetType: "ContributionCycle",
        targetId: cycleId,
        metadata: {
          groupId: cycle.groupId,
          fromState: cycle.state,
          toState: "GRACE",
          graceEndsAt: graceEndsAt.toISOString()
        }
      });
      await this.notifyUnpaidMembers(cycle, "CONTRIBUTION_GRACE_STARTED");

      return {
        cycle: this.toPublicCycle(updatedCycle),
        recordedEvents: [],
        nextStep: "WAIT_FOR_GRACE"
      };
    }

    const graceEndsAt = cycle.graceEndsAt ?? (config.graceHours > 0 ? this.hoursAfter(cycle.dueAt, config.graceHours) : cycle.dueAt);
    if (cycle.state === "GRACE" && now <= graceEndsAt) {
      return {
        cycle: this.toPublicCycle(cycle),
        recordedEvents: [],
        nextStep: "WAIT_FOR_GRACE"
      };
    }

    const unpaidMembers = await this.unpaidActiveMembers(cycle);
    const recordedEvents: Array<{ userId: string; eventType: "DEFAULT"; points: number }> = [];
    for (const member of unpaidMembers) {
      const alreadyRecorded = await this.assistScoreService.hasEvent({
        userId: member.userId,
        groupId: cycle.groupId,
        cycleId,
        eventType: "DEFAULT"
      });
      if (!alreadyRecorded) {
        await this.assistScoreService.recordEvent({
          userId: member.userId,
          groupId: cycle.groupId,
          cycleId,
          eventType: "DEFAULT",
          points: config.defaultPoints,
          metadata: {
            dueAt: cycle.dueAt.toISOString(),
            graceEndsAt: graceEndsAt.toISOString()
          }
        });
        recordedEvents.push({
          userId: member.userId,
          eventType: "DEFAULT",
          points: config.defaultPoints
        });
        await this.auditService.record({
          actorUserId: userId,
          action: "DEFAULT_RECORDED",
          targetType: "User",
          targetId: member.userId,
          metadata: {
            groupId: cycle.groupId,
            cycleId,
            points: config.defaultPoints
          }
        });
        await this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "ATS",
          templateKey: "CONTRIBUTION_DEFAULT_RECORDED",
          metadata: {
            groupId: cycle.groupId,
            cycleId,
            points: config.defaultPoints
          }
        });
      }
    }

    const recovery =
      group?.trustTier === "PREMIUM_TRUST"
        ? await this.attemptSystemRecoveryDebits(cycle, unpaidMembers)
        : { recoveredUserIds: [], recoveredTotal: 0 };
    const recoveredUserIds = recovery.recoveredUserIds;
    const stillUnpaidCount = unpaidMembers.length - recoveredUserIds.length;

    const updatedCycle = await this.prisma.contributionCycle.update({
      where: { id: cycleId },
      data: {
        state: stillUnpaidCount > 0 ? "NEEDS_ATTENTION" : "READY_TO_PAY",
        graceEndsAt,
        collectedTotal: Number(cycle.collectedTotal) + recovery.recoveredTotal
      },
      include: this.cycleInclude()
    });
    await this.auditService.record({
      actorUserId: userId,
      action: "CYCLE_EVALUATED",
      targetType: "ContributionCycle",
      targetId: cycleId,
      metadata: {
        groupId: cycle.groupId,
        fromState: cycle.state,
        toState: updatedCycle.state,
        recordedDefaultEvents: recordedEvents.length,
        systemRecoveryDebits: recoveredUserIds.length
      }
    });

    return {
      cycle: this.toPublicCycle(updatedCycle),
      recordedEvents,
      nextStep: updatedCycle.state === "READY_TO_PAY" ? "PROCESS_PAYOUT" : "REVIEW_DEFAULTS"
    };
  }

  /**
   * System-only recovery debit, per docs/06-ats-and-state-machines.md.
   * Eligibility: the member already received a payout in this group (the
   * only debit-mandate signal currently modeled, since Mono integration is
   * deferred), the cycle has reached default, and the member has not
   * exceeded 3 attempts or 30 days since the cycle's due date. Never
   * triggered by an admin or member action directly — only as a side
   * effect of evaluate() reaching this point, which is the closest this
   * synchronous mock system has to a system-only trigger.
   */
  private async attemptSystemRecoveryDebits(
    cycle: CycleWithRelations,
    unpaidMembers: Array<{ userId: string }>
  ): Promise<{ recoveredUserIds: string[]; recoveredTotal: number }> {
    const recoveredUserIds: string[] = [];
    let recoveredTotal = 0;
    const daysSinceDue = (Date.now() - cycle.dueAt.getTime()) / (24 * 60 * 60 * 1000);
    if (daysSinceDue > MAX_RECOVERY_WINDOW_DAYS) {
      return { recoveredUserIds, recoveredTotal };
    }

    for (const member of unpaidMembers) {
      const hasPriorPayout = await this.prisma.payout.findFirst({
        where: { groupId: cycle.groupId, recipientUserId: member.userId, status: "COMPLETED" }
      });
      if (!hasPriorPayout) {
        continue;
      }

      const priorAttempts = await this.prisma.recoveryAttempt.count({
        where: { cycleId: cycle.id, userId: member.userId }
      });
      if (priorAttempts >= MAX_RECOVERY_ATTEMPTS) {
        continue;
      }

      const amount = Number(cycle.expectedTotal) / Math.max(unpaidMembers.length + cycle.payments.length, 1);
      const balance = await this.walletsService.getBalance(member.userId);
      if (balance === null || balance < amount) {
        await this.prisma.recoveryAttempt.create({
          data: {
            groupId: cycle.groupId,
            cycleId: cycle.id,
            userId: member.userId,
            amount,
            attemptNumber: priorAttempts + 1,
            status: "FAILED",
            failureReason: balance === null ? "No wallet" : "Insufficient balance",
            providerReference: `mock-recovery-${cycle.id}-${member.userId}-${priorAttempts + 1}`
          }
        });
        await this.auditService.record({
          action: "RECOVERY_ATTEMPT_RECORDED",
          targetType: "RecoveryAttempt",
          targetId: member.userId,
          metadata: { groupId: cycle.groupId, cycleId: cycle.id, userId: member.userId, status: "FAILED" }
        });
        continue;
      }

      const recoveryAttempt = await this.prisma.recoveryAttempt.create({
        data: {
          groupId: cycle.groupId,
          cycleId: cycle.id,
          userId: member.userId,
          amount,
          attemptNumber: priorAttempts + 1,
          status: "SUCCEEDED",
          providerReference: `mock-recovery-${cycle.id}-${member.userId}-${priorAttempts + 1}`
        }
      });

      const payment = await this.prisma.contributionPayment.create({
        data: {
          cycleId: cycle.id,
          groupId: cycle.groupId,
          userId: member.userId,
          amount,
          dueAt: cycle.dueAt,
          paidAt: new Date(),
          status: "PAID",
          walletTransactionId: recoveryAttempt.providerReference,
          idempotencyKey: `recovery-${recoveryAttempt.id}`
        }
      });

      await this.walletsService.recordTransaction({
        userId: member.userId,
        type: "DEBIT",
        amount,
        idempotencyKey: `wallet-recovery-${recoveryAttempt.id}`,
        providerReference: recoveryAttempt.providerReference ?? undefined,
        metadata: { cycleId: cycle.id, groupId: cycle.groupId, recoveryAttemptId: recoveryAttempt.id }
      });

      await this.assistScoreService.recordEvent({
        userId: member.userId,
        groupId: cycle.groupId,
        cycleId: cycle.id,
        eventType: "RECOVERY",
        points: 8,
        metadata: {
          amount,
          attemptNumber: recoveryAttempt.attemptNumber,
          systemTriggered: true
        }
      });
      await this.auditService.record({
        action: "RECOVERY_ATTEMPT_RECORDED",
        targetType: "RecoveryAttempt",
        targetId: recoveryAttempt.id,
        metadata: {
          groupId: cycle.groupId,
          cycleId: cycle.id,
          userId: member.userId,
          amount,
          attemptNumber: recoveryAttempt.attemptNumber
        }
      });
      await this.notificationsService.createFromTemplate({
        userId: member.userId,
        type: "CONTRIBUTION",
        templateKey: "RECOVERY_PAYMENT_RECORDED",
        metadata: {
          groupId: cycle.groupId,
          cycleId: cycle.id,
          paymentId: payment.id,
          systemTriggered: true
        }
      });

      recoveredUserIds.push(member.userId);
      recoveredTotal += amount;
    }

    return { recoveredUserIds, recoveredTotal };
  }

  async processPayout(cycleId: string, userId: string, dto: ProcessPayoutDto) {
    const cycle = await this.getCycleOrThrow(cycleId);
    await this.assertGroupAdmin(cycle.groupId, userId);

    if (cycle.state !== "READY_TO_PAY") {
      throw new BadRequestException("Payout is blocked until full collection is complete.");
    }

    const existing = await this.prisma.payout.findUnique({
      where: { idempotencyKey: dto.idempotencyKey }
    });
    if (existing) {
      const nextCycle = await this.prisma.contributionCycle.findUnique({
        where: {
          groupId_cycleNumber: {
            groupId: cycle.groupId,
            cycleNumber: cycle.cycleNumber + 1
          }
        },
        include: this.cycleInclude()
      });

      return {
        payout: this.toPublicPayout(existing),
        cycle: this.toPublicCycle(cycle),
        nextCycle: nextCycle ? this.toPublicCycle(nextCycle) : null,
        nextStep: nextCycle ? "NEXT_CYCLE_CREATED" : "GROUP_COMPLETED"
      };
    }

    const payout = await this.prisma.payout.create({
      data: {
        cycleId,
        groupId: cycle.groupId,
        recipientUserId: cycle.recipientUserId,
        amount: cycle.payoutAmount,
        platformFeeAmount: cycle.platformFeeAmount,
        status: "COMPLETED",
        providerReference: `mock-payout-${dto.idempotencyKey}`,
        idempotencyKey: dto.idempotencyKey,
        completedAt: new Date()
      }
    });

    await this.walletsService.recordTransaction({
      userId: cycle.recipientUserId,
      type: "CREDIT",
      amount: Number(payout.amount),
      idempotencyKey: `wallet-${dto.idempotencyKey}`,
      providerReference: payout.providerReference ?? undefined,
      metadata: { cycleId, groupId: cycle.groupId, payoutId: payout.id }
    });

    const updatedCycle = await this.prisma.contributionCycle.update({
      where: { id: cycleId },
      data: { state: "PAID" },
      include: this.cycleInclude()
    });
    const rollover = await this.rolloverAfterPaidCycle(updatedCycle, userId);

    await this.auditService.record({
      actorUserId: userId,
      action: "PAYOUT_PROCESSED",
      targetType: "Payout",
      targetId: payout.id,
      metadata: {
        groupId: cycle.groupId,
        cycleId,
        recipientUserId: cycle.recipientUserId,
        amount: Number(cycle.payoutAmount)
      }
    });
    await this.notificationsService.createFromTemplate({
      userId: cycle.recipientUserId,
      type: "PAYOUT",
      templateKey: "PAYOUT_COMPLETED",
      metadata: {
        groupId: cycle.groupId,
        cycleId,
        payoutId: payout.id
      }
    });

    return {
      payout: this.toPublicPayout(payout),
      cycle: this.toPublicCycle(updatedCycle),
      nextCycle: rollover.nextCycle ? this.toPublicCycle(rollover.nextCycle) : null,
      nextStep: rollover.nextCycle ? "NEXT_CYCLE_CREATED" : "GROUP_COMPLETED"
    };
  }

  async createFirstCycleForGroup(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          where: { status: "ACTIVE" },
          orderBy: [{ payoutOrder: "asc" }, { joinedAt: "asc" }]
        }
      }
    });
    if (!group || group.members.length === 0) {
      throw new NotFoundException("Group members not found.");
    }

    const cycleAmounts = this.calculateCycleAmounts(group, 1);
    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + 7);

    await this.prisma.contributionCycle.upsert({
      where: {
        groupId_cycleNumber: {
          groupId,
          cycleNumber: 1
        }
      },
      update: {},
      create: {
        groupId,
        cycleNumber: 1,
        dueAt,
        recipientUserId: group.members[0].userId,
        expectedTotal: cycleAmounts.expectedTotal,
        platformFeeAmount: cycleAmounts.platformFeeAmount,
        adminFeeEnabled: cycleAmounts.adminFeeEnabled,
        adminFeeAmount: cycleAmounts.adminFeeAmount,
        adminFeeTotalAmount: cycleAmounts.adminFeeTotalAmount,
        adminFeeMode: cycleAmounts.adminFeeMode,
        payoutAmount: cycleAmounts.payoutAmount
      }
    });
  }

  private async getCycleOrThrow(cycleId: string) {
    const cycle = await this.prisma.contributionCycle.findUnique({
      where: { id: cycleId },
      include: this.cycleInclude()
    });
    if (!cycle) {
      throw new NotFoundException("Cycle not found.");
    }

    return cycle;
  }

  private async assertCanViewGroup(groupId: string, userId: string) {
    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      }
    });
    if (!membership) {
      throw new ForbiddenException("Only group members can view these cycles.");
    }
  }

  private async assertGroupAdmin(groupId: string, userId: string) {
    const membership = await this.prisma.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      }
    });
    if (!membership || membership.role !== "ADMIN") {
      throw new ForbiddenException("Only the group admin can process payouts.");
    }
  }

  private async unpaidActiveMembers(cycle: CycleWithRelations) {
    const paidUserIds = new Set(
      cycle.payments
        .filter((payment) => payment.status === "PAID")
        .map((payment) => payment.userId)
    );

    return this.prisma.groupMember.findMany({
      where: {
        groupId: cycle.groupId,
        status: "ACTIVE",
        userId: { notIn: Array.from(paidUserIds) }
      },
      select: {
        userId: true
      }
    });
  }

  private async notifyUnpaidMembers(
    cycle: CycleWithRelations,
    templateKey: "CONTRIBUTION_GRACE_STARTED"
  ) {
    const unpaidMembers = await this.unpaidActiveMembers(cycle);
    await Promise.all(
      unpaidMembers.map((member) =>
        this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "CONTRIBUTION",
          templateKey,
          metadata: {
            groupId: cycle.groupId,
            cycleId: cycle.id
          }
        })
      )
    );
  }

  private async rolloverAfterPaidCycle(cycle: CycleWithRelations, actorUserId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: cycle.groupId },
      include: {
        members: {
          where: { status: "ACTIVE" },
          orderBy: [{ payoutOrder: "asc" }, { joinedAt: "asc" }]
        }
      }
    });
    if (!group || group.status !== "ACTIVE" || group.members.length === 0) {
      return { nextCycle: null };
    }

    if (cycle.cycleNumber >= group.members.length) {
      await this.prisma.group.update({
        where: { id: group.id },
        data: { status: "COMPLETED" }
      });
      await this.auditService.record({
        actorUserId,
        action: "CYCLE_ROLLED_OVER",
        targetType: "Group",
        targetId: group.id,
        metadata: {
          completedAfterCycle: cycle.cycleNumber,
          nextCycleCreated: false
        }
      });

      return { nextCycle: null };
    }

    const cycleNumber = cycle.cycleNumber + 1;
    const recipient = group.members[cycle.cycleNumber];
    const cycleAmounts = this.calculateCycleAmounts(group, cycleNumber);
    const dueAt = this.nextDueDate(cycle.dueAt, group.contributionFrequency);
    const nextCycle: CycleWithRelations = await this.prisma.contributionCycle.upsert({
      where: {
        groupId_cycleNumber: {
          groupId: group.id,
          cycleNumber
        }
      },
      update: {},
      create: {
        groupId: group.id,
        cycleNumber,
        dueAt,
        recipientUserId: recipient.userId,
        expectedTotal: cycleAmounts.expectedTotal,
        platformFeeAmount: cycleAmounts.platformFeeAmount,
        adminFeeEnabled: cycleAmounts.adminFeeEnabled,
        adminFeeAmount: cycleAmounts.adminFeeAmount,
        adminFeeTotalAmount: cycleAmounts.adminFeeTotalAmount,
        adminFeeMode: cycleAmounts.adminFeeMode,
        payoutAmount: cycleAmounts.payoutAmount
      },
      include: this.cycleInclude()
    });

    await this.auditService.record({
      actorUserId,
      action: "CYCLE_ROLLED_OVER",
      targetType: "ContributionCycle",
      targetId: nextCycle.id,
      metadata: {
        groupId: group.id,
        fromCycleNumber: cycle.cycleNumber,
        toCycleNumber: cycleNumber,
        recipientUserId: recipient.userId,
        nextCycleCreated: true
      }
    });

    await Promise.all(
      group.members.map((member) =>
        this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "GROUP",
          templateKey: "GROUP_STARTED",
          variables: {
            groupName: `${group.name} cycle ${cycleNumber}`
          },
          metadata: {
            groupId: group.id,
            cycleId: nextCycle.id,
            cycleNumber
          }
        })
      )
    );

    return { nextCycle };
  }

  private daysAfter(date: Date, days: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  private hoursAfter(date: Date, hours: number) {
    const next = new Date(date);
    next.setHours(next.getHours() + hours);
    return next;
  }

  private calculateCycleAmounts(group: GroupForCycleAmounts, cycleNumber: number) {
    const memberCount = group.members.length;
    const recipient = group.members[cycleNumber - 1];
    const contributionTotal = Number(group.contributionAmount) * memberCount;
    const configuredAdminFeeAmount = group.adminFeeEnabled ? Number(group.adminFeeAmount) : 0;
    const topUpMemberCount = cycleNumber === 1
      ? group.members.filter((member) => member.adminFeeMode === "TOP_UP").length
      : 0;
    const deductedAdminFeeAmount =
      configuredAdminFeeAmount > 0 && recipient?.adminFeeMode === "DEDUCT_FROM_PAYOUT"
        ? configuredAdminFeeAmount
        : 0;
    const topUpAdminFeeAmount = configuredAdminFeeAmount * topUpMemberCount;
    const adminFeeTotalAmount = topUpAdminFeeAmount + deductedAdminFeeAmount;
    const expectedTotal = contributionTotal + topUpAdminFeeAmount;
    const platformFeeAmount = Math.round(contributionTotal * 0.01 * 100) / 100;
    const payoutAmount = contributionTotal -
      platformFeeAmount -
      deductedAdminFeeAmount;

    const adminFeeMode: AdminFeeMode =
      topUpAdminFeeAmount > 0 ? "TOP_UP" : deductedAdminFeeAmount > 0 ? "DEDUCT_FROM_PAYOUT" : "TOP_UP";

    return {
      adminFeeEnabled: group.adminFeeEnabled && configuredAdminFeeAmount > 0,
      adminFeeAmount: adminFeeTotalAmount > 0 ? configuredAdminFeeAmount : 0,
      adminFeeMode,
      adminFeeTotalAmount,
      expectedTotal,
      platformFeeAmount,
      payoutAmount
    };
  }

  private nextDueDate(date: Date, frequency: ContributionFrequency) {
    const daysByFrequency: Record<ContributionFrequency, number> = {
      DAILY: 1,
      WEEKLY: 7,
      MONTHLY: 30
    };

    return this.daysAfter(date, daysByFrequency[frequency]);
  }

  private cycleInclude() {
    return {
      recipient: {
        select: {
          firstName: true,
          lastName: true
        }
      },
      payments: {
        orderBy: { createdAt: "asc" },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true
            }
          }
        }
      },
      payout: true
    } as const;
  }

  private toPublicCycle(cycle: CycleWithRelations) {
    return {
      id: cycle.id,
      groupId: cycle.groupId,
      cycleNumber: cycle.cycleNumber,
      dueAt: cycle.dueAt.toISOString(),
      graceEndsAt: cycle.graceEndsAt?.toISOString() ?? null,
      recipientUserId: cycle.recipientUserId,
      recipientName: `${cycle.recipient.firstName} ${cycle.recipient.lastName}`,
      state: cycle.state,
      expectedTotal: Number(cycle.expectedTotal),
      collectedTotal: Number(cycle.collectedTotal),
      platformFeeAmount: Number(cycle.platformFeeAmount),
      adminFeeEnabled: cycle.adminFeeEnabled,
      adminFeeAmount: Number(cycle.adminFeeAmount),
      adminFeeTotalAmount: Number(cycle.adminFeeTotalAmount),
      adminFeeMode: cycle.adminFeeMode,
      payoutAmount: Number(cycle.payoutAmount),
      lateFeeTotalAmount: Number(cycle.lateFeeTotalAmount),
      payments: cycle.payments.map((payment) => this.toPublicPayment(payment)),
      payout: cycle.payout ? this.toPublicPayout(cycle.payout) : null
    };
  }

  private toPublicPayment(
    payment: ContributionPayment & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  ) {
    return {
      id: payment.id,
      cycleId: payment.cycleId,
      groupId: payment.groupId,
      userId: payment.userId,
      amount: Number(payment.amount),
      lateFeeAmount: Number(payment.lateFeeAmount),
      dueAt: payment.dueAt.toISOString(),
      paidAt: payment.paidAt?.toISOString() ?? null,
      status: payment.status,
      failureReason: payment.failureReason,
      memberName: `${payment.user.firstName} ${payment.user.lastName}`
    };
  }

  private toPublicPayout(payout: Payout) {
    return {
      id: payout.id,
      cycleId: payout.cycleId,
      groupId: payout.groupId,
      recipientUserId: payout.recipientUserId,
      amount: Number(payout.amount),
      platformFeeAmount: Number(payout.platformFeeAmount),
      status: payout.status,
      providerReference: payout.providerReference,
      initiatedAt: payout.initiatedAt.toISOString(),
      completedAt: payout.completedAt?.toISOString() ?? null
    };
  }
}
