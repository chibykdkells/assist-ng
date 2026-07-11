import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import type { AdminFeeMode, CommunityTrustSignal, GroupInvitation, GroupJoinRequest, GroupMember } from "@prisma/client";
import { AssistScoreService } from "../assist-score/assist-score.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CommunityTrustSignalDto } from "./dto/community-trust-signal.dto";
import { CreateGroupDto } from "./dto/create-group.dto";
import { InviteMemberDto } from "./dto/invite-member.dto";
import { JoinRequestDto } from "./dto/join-request.dto";
import { JoinConsentDto } from "./dto/join-consent.dto";
import { ReviewJoinRequestDto } from "./dto/review-join-request.dto";
import { StartGroupDto } from "./dto/start-group.dto";

type GroupWithMembers = {
  id: string;
  name: string;
  description: string | null;
  contributionAmount: unknown;
  contributionFrequency: string;
  memberCap: number | null;
  visibility: string;
  collectionMethod: string;
  adminFeeEnabled: boolean;
  adminFeeAmount: unknown;
  adminFeeMode: AdminFeeMode;
  trustTier: string;
  enforcementMode: string;
  payoutMethod: string;
  payoutOrderMethod: string;
  cooperativeId: string | null;
  status: string;
  startedAt: Date | null;
  createdAt: Date;
  members: Array<
    GroupMember & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  >;
  invitations: Array<
    GroupInvitation & {
      invitedUser: {
        firstName: string;
        lastName: string;
      };
      invitedBy: {
        firstName: string;
        lastName: string;
      };
    }
  >;
  joinRequests: Array<
    GroupJoinRequest & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  >;
  communityTrustSignals: Array<
    CommunityTrustSignal & {
      fromUser: {
        firstName: string;
        lastName: string;
      };
      toUser: {
        firstName: string;
        lastName: string;
      };
    }
  >;
};

@Injectable()
export class GroupsService {
  constructor(
    private readonly assistScoreService: AssistScoreService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService
  ) {}

  async create(userId: string, dto: CreateGroupDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true }
    });

    if (!user) {
      throw new NotFoundException("User not found.");
    }

    if (dto.cooperativeId) {
      const cooperativeMembership = await this.prisma.cooperativeMember.findUnique({
        where: { cooperativeId_userId: { cooperativeId: dto.cooperativeId, userId } }
      });
      if (!cooperativeMembership || cooperativeMembership.status !== "ACTIVE" || cooperativeMembership.role !== "ADMIN") {
        throw new ForbiddenException("Only a cooperative admin can create a group under this cooperative.");
      }
    }

    // Only a platform admin can create a PUBLIC (publicly discoverable) group.
    // Everyone else's groups are PRIVATE — visible only to members and the
    // people they invite — so no one's group list fills with unrelated groups.
    const visibility = user.role === "PLATFORM_ADMIN" ? dto.visibility : "PRIVATE";

    const group = await this.prisma.group.create({
      data: {
        ...dto,
        visibility,
        createdById: userId,
        members: {
          create: {
            userId,
            role: "ADMIN"
          }
        }
      },
      include: this.groupInclude()
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "GROUP_CREATED",
      targetType: "Group",
      targetId: group.id,
      metadata: {
        name: group.name,
        contributionAmount: Number(group.contributionAmount)
      }
    });

    return {
      group: this.toPublicGroup(group),
      nextStep: "INVITE_OR_START"
    };
  }

  async list(userId: string) {
    const groups = await this.prisma.group.findMany({
      where: {
        OR: [
          // Publicly discoverable groups are only those created by a platform
          // admin. Otherwise a user sees only groups they created or are a
          // member of (accepting an invitation adds the membership).
          { visibility: "PUBLIC", createdBy: { role: "PLATFORM_ADMIN" } },
          { createdById: userId },
          { members: { some: { userId } } }
        ]
      },
      orderBy: { createdAt: "desc" },
      include: this.groupInclude()
    });

    return {
      groups: groups.map((group) => this.toPublicGroup(group))
    };
  }

  async detail(groupId: string, userId: string) {
    const group = await this.getGroupOrThrow(groupId);
    const cycles = await this.prisma.contributionCycle.findMany({
      where: { groupId },
      orderBy: { cycleNumber: "asc" },
      include: { payout: true }
    });
    const consent = await this.prisma.groupJoinConsent.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      }
    });
    const membership = group.members.find((member) => member.userId === userId);

    return {
      group: this.toPublicGroup(group),
      cycleSummary: this.toCycleSummary(group.status, cycles),
      requirements: this.requirementsFor(group.trustTier),
      currentUser: {
        isMember: Boolean(membership),
        hasConsented: Boolean(consent),
        canJoin: await this.canJoin(group, userId, Boolean(consent), Boolean(membership))
      },
      members: group.members.map((member) => this.toPublicMember(member)),
      invitations: group.invitations.map((invitation) => this.toPublicInvitation(invitation)),
      joinRequests: group.joinRequests.map((request) => this.toPublicJoinRequest(request)),
      communityTrustSignals: group.communityTrustSignals.map((signal) => this.toPublicCommunityTrustSignal(signal))
    };
  }

  async consent(groupId: string, userId: string, dto: JoinConsentDto) {
    await this.getGroupOrThrow(groupId);

    const consent = await this.prisma.groupJoinConsent.upsert({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      },
      update: {
        adminFeeMode: dto.adminFeeMode,
        termsVersion: dto.termsVersion,
        consentedAt: new Date()
      },
      create: {
        adminFeeMode: dto.adminFeeMode,
        groupId,
        userId,
        termsVersion: dto.termsVersion
      }
    });

    return {
      consent: {
        groupId: consent.groupId,
        userId: consent.userId,
        adminFeeMode: consent.adminFeeMode,
        termsVersion: consent.termsVersion,
        consentedAt: consent.consentedAt.toISOString()
      },
      nextStep: "JOIN_GROUP"
    };
  }

  async join(groupId: string, userId: string) {
    const group = await this.getGroupOrThrow(groupId);
    const consent = await this.prisma.groupJoinConsent.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      }
    });

    await this.assertJoinable(group, userId, Boolean(consent));

    const membership = await this.prisma.groupMember.create({
      data: {
        adminFeeMode: consent?.adminFeeMode ?? "TOP_UP",
        groupId,
        userId,
        role: "MEMBER"
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true
          }
        }
      }
    });

    return {
      membership: this.toPublicMember(membership),
      nextStep: "VIEW_GROUP"
    };
  }

  async invite(groupId: string, adminUserId: string, dto: InviteMemberDto) {
    const group = await this.getGroupOrThrow(groupId);
    this.assertGroupAdmin(group, adminUserId);

    if (group.status !== "OPEN") {
      throw new ConflictException("Only open groups can receive invitations.");
    }

    const invitedUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true }
    });
    if (!invitedUser) {
      throw new NotFoundException("Invited user not found.");
    }

    if (group.members.some((member) => member.userId === invitedUser.id)) {
      throw new ConflictException("User is already a member of this group.");
    }

    const invitation = await this.prisma.groupInvitation.upsert({
      where: {
        groupId_invitedUserId: {
          groupId,
          invitedUserId: invitedUser.id
        }
      },
      update: {
        status: "PENDING",
        message: dto.message ?? null,
        invitedById: adminUserId,
        respondedAt: null
      },
      create: {
        groupId,
        invitedUserId: invitedUser.id,
        invitedById: adminUserId,
        message: dto.message
      },
      include: this.invitationInclude()
    });

    return {
      invitation: this.toPublicInvitation(invitation),
      nextStep: "WAIT_FOR_MEMBER_RESPONSE"
    };
  }

  async requestToJoin(groupId: string, userId: string, dto: JoinRequestDto) {
    const group = await this.getGroupOrThrow(groupId);

    if (group.status !== "OPEN") {
      throw new ConflictException("Only open groups can receive join requests.");
    }

    if (group.members.some((member) => member.userId === userId)) {
      throw new ConflictException("User is already a member of this group.");
    }

    const joinRequest = await this.prisma.groupJoinRequest.upsert({
      where: {
        groupId_userId: {
          groupId,
          userId
        }
      },
      update: {
        status: "PENDING",
        message: dto.message ?? null,
        respondedAt: null
      },
      create: {
        groupId,
        userId,
        message: dto.message
      },
      include: this.joinRequestInclude()
    });

    return {
      joinRequest: this.toPublicJoinRequest(joinRequest),
      nextStep: "WAIT_FOR_ADMIN_REVIEW"
    };
  }

  async reviewJoinRequest(
    groupId: string,
    requestId: string,
    adminUserId: string,
    dto: ReviewJoinRequestDto
  ) {
    const group = await this.getGroupOrThrow(groupId);
    this.assertGroupAdmin(group, adminUserId);

    const existingRequest = await this.prisma.groupJoinRequest.findFirst({
      where: {
        id: requestId,
        groupId
      }
    });
    if (!existingRequest) {
      throw new NotFoundException("Join request not found.");
    }

    const joinRequest = await this.prisma.groupJoinRequest.update({
      where: { id: requestId },
      data: {
        status: dto.status,
        respondedAt: new Date()
      },
      include: this.joinRequestInclude()
    });

    return {
      joinRequest: this.toPublicJoinRequest(joinRequest),
      nextStep: "MEMBER_CAN_JOIN"
    };
  }

  async start(groupId: string, userId: string, dto: StartGroupDto) {
    const group = await this.getGroupOrThrow(groupId);

    const adminMembership = group.members.find(
      (member) => member.userId === userId && member.role === "ADMIN"
    );
    if (!adminMembership) {
      throw new ForbiddenException("Only the group admin can start this group.");
    }

    if (group.status !== "OPEN") {
      throw new ConflictException("Only open groups can be started.");
    }

    if (group.members.length < 2) {
      throw new BadRequestException("A group needs at least two members before it can start.");
    }

    const orderedUserIds = await this.resolveStartingPayoutOrder(group, dto);
    const orderedMembers = orderedUserIds.map(
      (memberUserId) => group.members.find((member) => member.userId === memberUserId)!
    );

    await this.prisma.$transaction(
      orderedMembers.map((member, index) =>
        this.prisma.groupMember.update({
          where: { id: member.id },
          data: { payoutOrder: index + 1 }
        })
      )
    );

    const started = await this.prisma.group.update({
      where: { id: groupId },
      data: {
        status: "ACTIVE",
        startedAt: new Date()
      },
      include: this.groupInclude()
    });
    const cycleAmounts = this.calculateCycleAmounts({ ...started, members: orderedMembers }, 1);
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
        recipientUserId: orderedUserIds[0],
        expectedTotal: cycleAmounts.expectedTotal,
        platformFeeAmount: cycleAmounts.platformFeeAmount,
        adminFeeEnabled: cycleAmounts.adminFeeEnabled,
        adminFeeAmount: cycleAmounts.adminFeeAmount,
        adminFeeTotalAmount: cycleAmounts.adminFeeTotalAmount,
        adminFeeMode: cycleAmounts.adminFeeMode,
        payoutAmount: cycleAmounts.payoutAmount
      }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "GROUP_STARTED",
      targetType: "Group",
      targetId: groupId,
      metadata: {
        memberCount: started.members.length
      }
    });

    await Promise.all(
      started.members.map((member) =>
        this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "GROUP",
          templateKey: "GROUP_STARTED",
          variables: {
            groupName: started.name
          },
          metadata: {
            groupId
          }
        })
      )
    );

    return {
      group: this.toPublicGroup(started),
      nextStep: "CREATE_CONTRIBUTION_CYCLES"
    };
  }

  async recordCommunityTrustSignal(
    groupId: string,
    targetUserId: string,
    fromUserId: string,
    dto: CommunityTrustSignalDto
  ) {
    const group = await this.getGroupOrThrow(groupId);
    if (targetUserId === fromUserId) {
      throw new BadRequestException("Members cannot record community trust signals for themselves.");
    }

    const fromMembership = group.members.find((member) => member.userId === fromUserId);
    const targetMembership = group.members.find((member) => member.userId === targetUserId);
    if (!fromMembership || !targetMembership) {
      throw new ForbiddenException("Only active members can record community trust signals for group peers.");
    }

    const existing = await this.prisma.communityTrustSignal.findUnique({
      where: {
        groupId_fromUserId_toUserId: {
          groupId,
          fromUserId,
          toUserId: targetUserId
        }
      }
    });
    const signal = await this.prisma.communityTrustSignal.upsert({
      where: {
        groupId_fromUserId_toUserId: {
          groupId,
          fromUserId,
          toUserId: targetUserId
        }
      },
      update: {
        signalType: dto.signalType,
        message: dto.message ?? null
      },
      create: {
        groupId,
        fromUserId,
        toUserId: targetUserId,
        signalType: dto.signalType,
        message: dto.message
      },
      include: this.communityTrustSignalInclude()
    });

    if (!existing || existing.signalType !== dto.signalType) {
      await this.assistScoreService.recordEvent({
        userId: targetUserId,
        groupId,
        eventType: dto.signalType === "ENDORSEMENT" ? "COMMUNITY_ENDORSEMENT" : "COMMUNITY_CONCERN",
        points: dto.signalType === "ENDORSEMENT" ? 5 : -10,
        metadata: {
          fromUserId,
          signalId: signal.id
        }
      });
    }

    await this.auditService.record({
      actorUserId: fromUserId,
      action: "COMMUNITY_SIGNAL_RECORDED",
      targetType: "User",
      targetId: targetUserId,
      metadata: {
        groupId,
        signalType: dto.signalType
      }
    });

    await this.notificationsService.createFromTemplate({
      userId: targetUserId,
      type: "ATS",
      templateKey:
        dto.signalType === "ENDORSEMENT"
          ? "COMMUNITY_ENDORSEMENT_RECEIVED"
          : "COMMUNITY_CONCERN_RECORDED",
      metadata: {
        groupId,
        signalId: signal.id,
        signalType: dto.signalType
      }
    });

    return {
      signal: this.toPublicCommunityTrustSignal(signal),
      nextStep: "COMMUNITY_SIGNAL_RECORDED"
    };
  }

  private async assertJoinable(
    group: GroupWithMembers,
    userId: string,
    hasConsented: boolean
  ) {
    const existing = group.members.find((member) => member.userId === userId);
    if (existing) {
      throw new ConflictException("User is already a member of this group.");
    }

    if (!(await this.canJoin(group, userId, hasConsented, false))) {
      throw new BadRequestException("Join requirements are not satisfied.");
    }
  }

  private async canJoin(
    group: GroupWithMembers,
    userId: string,
    hasConsented: boolean,
    isMember: boolean
  ) {
    // A null memberCap means no fixed cap — the group stays open to invites
    // (the join gate on group.status === "OPEN" still locks it once started).
    const atCapacity = group.memberCap != null && group.members.length >= group.memberCap;
    if (isMember || group.status !== "OPEN" || atCapacity || !hasConsented) {
      return false;
    }

    const [wallet, verification] = await Promise.all([
      this.prisma.wallet.findUnique({ where: { userId } }),
      this.prisma.userVerification.findUnique({ where: { userId } })
    ]);

    return Boolean(wallet && verification?.identityVerifiedAt);
  }

  private async getGroupOrThrow(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: this.groupInclude()
    });

    if (!group) {
      throw new NotFoundException("Group not found.");
    }

    return group;
  }

  private groupInclude() {
    return {
      members: {
        where: { status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true
            }
          }
        }
      },
      invitations: {
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        include: this.invitationInclude()
      },
      joinRequests: {
        where: { status: "PENDING" },
        orderBy: { createdAt: "desc" },
        include: this.joinRequestInclude()
      },
      communityTrustSignals: {
        orderBy: { updatedAt: "desc" },
        include: this.communityTrustSignalInclude()
      }
    } as const;
  }

  private invitationInclude() {
    return {
      invitedUser: {
        select: {
          firstName: true,
          lastName: true
        }
      },
      invitedBy: {
        select: {
          firstName: true,
          lastName: true
        }
      }
    } as const;
  }

  private joinRequestInclude() {
    return {
      user: {
        select: {
          firstName: true,
          lastName: true
        }
      }
    } as const;
  }

  private communityTrustSignalInclude() {
    return {
      fromUser: {
        select: {
          firstName: true,
          lastName: true
        }
      },
      toUser: {
        select: {
          firstName: true,
          lastName: true
        }
      }
    } as const;
  }

  private requirementsFor(trustTier: string) {
    return {
      identityVerificationRequired: true,
      walletRequired: true,
      joinConsentRequired: true,
      debitMandateRequired: trustTier === "PREMIUM_TRUST"
    };
  }

  private toCycleSummary(
    groupStatus: string,
    cycles: Array<{
      cycleNumber: number;
      state: string;
      collectedTotal: unknown;
      payout: { amount: unknown; completedAt: Date | null; status: string } | null;
    }>
  ) {
    const activeCycle = cycles.find((cycle) =>
      ["COLLECTING", "GRACE", "NEEDS_ATTENTION", "READY_TO_PAY", "PAYOUT_PENDING"].includes(cycle.state)
    );
    const lastCompletedPayout = cycles
      .map((cycle) => cycle.payout?.completedAt ?? null)
      .filter((completedAt): completedAt is Date => Boolean(completedAt))
      .sort((left, right) => right.getTime() - left.getTime())[0] ?? null;

    return {
      totalCycles: cycles.length,
      paidCycles: cycles.filter((cycle) => cycle.state === "PAID").length,
      activeCycleNumber: activeCycle?.cycleNumber ?? null,
      activeCycleState: activeCycle?.state ?? null,
      totalCollected: cycles.reduce((total, cycle) => total + Number(cycle.collectedTotal), 0),
      totalPaidOut: cycles.reduce((total, cycle) => {
        if (cycle.payout?.status !== "COMPLETED") {
          return total;
        }

        return total + Number(cycle.payout.amount);
      }, 0),
      lastPayoutCompletedAt: lastCompletedPayout?.toISOString() ?? null,
      nextAction: this.groupCycleNextAction(groupStatus, activeCycle?.state ?? null, cycles.length)
    };
  }

  private groupCycleNextAction(groupStatus: string, activeCycleState: string | null, cycleCount: number) {
    if (groupStatus === "COMPLETED") {
      return "GROUP_COMPLETED";
    }

    if (activeCycleState === "READY_TO_PAY") {
      return "PROCESS_PAYOUT";
    }

    if (activeCycleState) {
      return "COLLECT_CONTRIBUTIONS";
    }

    return cycleCount === 0 ? "START_GROUP" : "COLLECT_CONTRIBUTIONS";
  }

  private async resolveStartingPayoutOrder(group: GroupWithMembers, dto: StartGroupDto): Promise<string[]> {
    const activeMemberIds = group.members.map((member) => member.userId);

    if (group.payoutOrderMethod === "RANDOM_DRAW") {
      const shuffled = [...activeMemberIds];
      for (let i = shuffled.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    }

    if (group.payoutOrderMethod === "ADMIN_ASSIGNED") {
      if (!dto.payoutOrder) {
        throw new BadRequestException("This group requires an admin-assigned payout order to start.");
      }
      this.assertPayoutOrderIsPermutation(activeMemberIds, dto.payoutOrder);
      return dto.payoutOrder;
    }

    if (group.payoutOrderMethod === "VOTING_BASED") {
      const approvedProposal = await this.prisma.governanceProposal.findFirst({
        where: { groupId: group.id, type: "PAYOUT_ORDER_CHANGE", state: "APPROVED" },
        orderBy: { resolvedAt: "desc" }
      });
      if (!approvedProposal) {
        throw new BadRequestException(
          "This group requires an approved payout-order vote before it can start. Open a governance proposal first."
        );
      }
      const payload = approvedProposal.payload as { proposedOrder?: string[] };
      const proposedOrder = payload.proposedOrder ?? [];
      this.assertPayoutOrderIsPermutation(activeMemberIds, proposedOrder);
      return proposedOrder;
    }

    return activeMemberIds;
  }

  private assertPayoutOrderIsPermutation(activeMemberIds: string[], proposedOrder: string[]) {
    const activeSet = new Set(activeMemberIds);
    const proposedSet = new Set(proposedOrder);
    const isPermutation =
      proposedOrder.length === activeMemberIds.length &&
      proposedSet.size === proposedOrder.length &&
      proposedOrder.every((memberId) => activeSet.has(memberId));
    if (!isPermutation) {
      throw new BadRequestException("The payout order must include every active member exactly once.");
    }
  }

  private assertGroupAdmin(group: GroupWithMembers, userId: string) {
    const membership = group.members.find(
      (member) => member.userId === userId && member.role === "ADMIN"
    );
    if (!membership) {
      throw new ForbiddenException("Only the group admin can manage this group.");
    }
  }

  private toPublicGroup(group: GroupWithMembers) {
    return {
      id: group.id,
      name: group.name,
      description: group.description,
      contributionAmount: Number(group.contributionAmount),
      contributionFrequency: group.contributionFrequency,
      memberCap: group.memberCap,
      memberCount: group.members.length,
      visibility: group.visibility,
      collectionMethod: group.collectionMethod,
      adminFeeEnabled: group.adminFeeEnabled,
      adminFeeAmount: Number(group.adminFeeAmount),
      adminFeeMode: group.adminFeeMode,
      trustTier: group.trustTier,
      enforcementMode: group.enforcementMode,
      payoutMethod: group.payoutMethod,
      payoutOrderMethod: group.payoutOrderMethod,
      cooperativeId: group.cooperativeId,
      status: group.status,
      startedAt: group.startedAt?.toISOString() ?? null,
      createdAt: group.createdAt.toISOString()
    };
  }

  private toPublicMember(
    member: GroupMember & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  ) {
    return {
      id: member.id,
      userId: member.userId,
      role: member.role,
      status: member.status,
      adminFeeMode: member.adminFeeMode,
      joinedAt: member.joinedAt.toISOString(),
      name: `${member.user.firstName} ${member.user.lastName}`
    };
  }

  private toPublicInvitation(
    invitation: GroupInvitation & {
      invitedUser: {
        firstName: string;
        lastName: string;
      };
      invitedBy: {
        firstName: string;
        lastName: string;
      };
    }
  ) {
    return {
      id: invitation.id,
      groupId: invitation.groupId,
      invitedUserId: invitation.invitedUserId,
      invitedById: invitation.invitedById,
      status: invitation.status,
      message: invitation.message,
      createdAt: invitation.createdAt.toISOString(),
      respondedAt: invitation.respondedAt?.toISOString() ?? null,
      invitedUserName: `${invitation.invitedUser.firstName} ${invitation.invitedUser.lastName}`,
      invitedByName: `${invitation.invitedBy.firstName} ${invitation.invitedBy.lastName}`
    };
  }

  private toPublicJoinRequest(
    joinRequest: GroupJoinRequest & {
      user: {
        firstName: string;
        lastName: string;
      };
    }
  ) {
    return {
      id: joinRequest.id,
      groupId: joinRequest.groupId,
      userId: joinRequest.userId,
      status: joinRequest.status,
      message: joinRequest.message,
      createdAt: joinRequest.createdAt.toISOString(),
      respondedAt: joinRequest.respondedAt?.toISOString() ?? null,
      userName: `${joinRequest.user.firstName} ${joinRequest.user.lastName}`
    };
  }

  private toPublicCommunityTrustSignal(
    signal: CommunityTrustSignal & {
      fromUser: {
        firstName: string;
        lastName: string;
      };
      toUser: {
        firstName: string;
        lastName: string;
      };
    }
  ) {
    return {
      id: signal.id,
      groupId: signal.groupId,
      fromUserId: signal.fromUserId,
      toUserId: signal.toUserId,
      signalType: signal.signalType,
      message: signal.message,
      createdAt: signal.createdAt.toISOString(),
      updatedAt: signal.updatedAt.toISOString(),
      fromUserName: `${signal.fromUser.firstName} ${signal.fromUser.lastName}`,
      toUserName: `${signal.toUser.firstName} ${signal.toUser.lastName}`
    };
  }

  private calculateCycleAmounts(
    group: Pick<GroupWithMembers, "adminFeeAmount" | "adminFeeEnabled" | "contributionAmount" | "members">,
    cycleNumber: number
  ) {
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
}
