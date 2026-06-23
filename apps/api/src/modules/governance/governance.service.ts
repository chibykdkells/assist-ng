import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { CycleState, GovernanceProposal, GovernanceProposalType, GovernanceVote } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CastVoteDto } from "./dto/cast-vote.dto";
import { CreateMemberExitProposalDto } from "./dto/create-member-exit-proposal.dto";
import { CreateProposalDto } from "./dto/create-proposal.dto";

const VOTING_WINDOW_MS: Record<GovernanceProposalType, number> = {
  PAYOUT_ORDER_CHANGE: 24 * 60 * 60 * 1000,
  MEMBER_EXIT: 48 * 60 * 60 * 1000
};
const MAX_EXTENSIONS = 2;
const ACTIVE_CYCLE_STATES: CycleState[] = ["COLLECTING", "GRACE", "NEEDS_ATTENTION", "READY_TO_PAY", "PAYOUT_PENDING"];

type ProposalWithVotes = GovernanceProposal & { votes: GovernanceVote[] };
type PayoutOrderPayload = { proposedOrder: string[] };
type MemberExitPayload = {
  targetUserId: string;
  targetUserName: string;
  reason: string;
  pausedCycleId: string | null;
  pausedCyclePreviousState: string | null;
};

@Injectable()
export class GovernanceService {
  constructor(
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService
  ) {}

  async createProposal(groupId: string, userId: string, dto: CreateProposalDto) {
    const group = await this.getActiveGroupWithMembers(groupId, true);
    this.assertGroupAdmin(group, userId);

    const existingOpenProposal = await this.prisma.governanceProposal.findFirst({
      where: { groupId, state: "OPEN" }
    });
    if (existingOpenProposal) {
      throw new ConflictException("This group already has an open governance proposal.");
    }

    const activeMemberIds = group.members.map((member) => member.userId);
    const lockedRecipientIds = await this.getLockedRecipientIds(groupId);
    const remainingMemberIds = activeMemberIds.filter((memberId) => !lockedRecipientIds.has(memberId));

    if (remainingMemberIds.length < 2) {
      throw new BadRequestException("There are not enough remaining unpaid members to reorder.");
    }
    this.assertProposedOrderIsPermutation(remainingMemberIds, dto.proposedOrder);

    const quorumRequired = Math.floor(activeMemberIds.length / 2) + 1;
    const votingEndsAt = new Date(Date.now() + VOTING_WINDOW_MS.PAYOUT_ORDER_CHANGE);

    const proposal = await this.prisma.governanceProposal.create({
      data: {
        groupId,
        proposedById: userId,
        type: "PAYOUT_ORDER_CHANGE",
        payload: { proposedOrder: dto.proposedOrder } satisfies PayoutOrderPayload,
        quorumRequired,
        votingEndsAt
      },
      include: { votes: true }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "GOVERNANCE_PROPOSAL_CREATED",
      targetType: "GovernanceProposal",
      targetId: proposal.id,
      metadata: {
        groupId,
        type: proposal.type,
        quorumRequired,
        votingEndsAt: votingEndsAt.toISOString()
      }
    });

    await this.notifyVoteOpened(groupId, activeMemberIds, proposal.id);

    return {
      proposal: this.toPublicProposal(proposal),
      nextStep: "VOTE_OPEN"
    };
  }

  async createMemberExitProposal(groupId: string, userId: string, dto: CreateMemberExitProposalDto) {
    const group = await this.getActiveGroupWithMembers(groupId);
    this.assertGroupAdmin(group, userId);

    const target = group.members.find((member) => member.userId === dto.targetUserId);
    if (!target) {
      throw new BadRequestException("Target member is not an active member of this group.");
    }
    const targetUser = await this.prisma.user.findUnique({ where: { id: dto.targetUserId } });
    const targetUserName = targetUser ? `${targetUser.firstName} ${targetUser.lastName}` : dto.targetUserId;

    const existingOpenProposal = await this.prisma.governanceProposal.findFirst({
      where: { groupId, state: "OPEN" }
    });
    if (existingOpenProposal) {
      throw new ConflictException("This group already has an open governance proposal.");
    }

    const activeCycle = await this.prisma.contributionCycle.findFirst({
      where: { groupId, state: { in: ACTIVE_CYCLE_STATES } },
      orderBy: { cycleNumber: "desc" }
    });
    if (activeCycle?.recipientUserId === dto.targetUserId) {
      throw new BadRequestException(
        "This member is the recipient of the current contribution cycle. Wait until that cycle completes before proposing an exit."
      );
    }

    if (activeCycle) {
      await this.prisma.contributionCycle.update({
        where: { id: activeCycle.id },
        data: { state: "MEMBER_EXIT_REVIEW" }
      });
    }

    const activeMemberIds = group.members.map((member) => member.userId);
    const quorumRequired = Math.floor(activeMemberIds.length / 2) + 1;
    const votingEndsAt = new Date(Date.now() + VOTING_WINDOW_MS.MEMBER_EXIT);

    const proposal = await this.prisma.governanceProposal.create({
      data: {
        groupId,
        proposedById: userId,
        type: "MEMBER_EXIT",
        payload: {
          targetUserId: dto.targetUserId,
          targetUserName,
          reason: dto.reason,
          pausedCycleId: activeCycle?.id ?? null,
          pausedCyclePreviousState: activeCycle?.state ?? null
        } satisfies MemberExitPayload,
        quorumRequired,
        votingEndsAt
      },
      include: { votes: true }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "MEMBER_EXIT_PROPOSAL_CREATED",
      targetType: "GovernanceProposal",
      targetId: proposal.id,
      metadata: {
        groupId,
        targetUserId: dto.targetUserId,
        reason: dto.reason,
        quorumRequired,
        votingEndsAt: votingEndsAt.toISOString()
      }
    });

    await this.notifyVoteOpened(groupId, activeMemberIds, proposal.id);

    return {
      proposal: this.toPublicProposal(proposal),
      nextStep: "VOTE_OPEN"
    };
  }

  private async notifyVoteOpened(groupId: string, memberUserIds: string[], proposalId: string) {
    await Promise.all(
      memberUserIds.map((memberUserId) =>
        this.notificationsService.createFromTemplate({
          userId: memberUserId,
          type: "GOVERNANCE",
          templateKey: "GOVERNANCE_VOTE_OPENED",
          metadata: { groupId, proposalId }
        })
      )
    );
  }

  async listProposals(groupId: string, userId: string) {
    const group = await this.getGroupWithMembers(groupId);
    this.assertGroupMember(group, userId);

    const proposals = await this.prisma.governanceProposal.findMany({
      where: { groupId },
      orderBy: { createdAt: "desc" },
      include: { votes: true }
    });

    const resolved = await Promise.all(
      proposals.map((proposal) => this.resolveIfDue(proposal, group.members.length))
    );

    return {
      proposals: resolved.map((proposal) => this.toPublicProposal(proposal))
    };
  }

  async getProposal(proposalId: string, userId: string) {
    const proposal = await this.getProposalOrThrow(proposalId);
    const group = await this.getGroupWithMembers(proposal.groupId);
    this.assertGroupMember(group, userId);

    const resolved = await this.resolveIfDue(proposal, group.members.length);

    return {
      proposal: this.toPublicProposal(resolved)
    };
  }

  async castVote(proposalId: string, userId: string, dto: CastVoteDto) {
    const proposal = await this.getProposalOrThrow(proposalId);
    const group = await this.getGroupWithMembers(proposal.groupId);
    this.assertGroupMember(group, userId);

    if (proposal.state !== "OPEN") {
      throw new ConflictException("This proposal is no longer open for voting.");
    }
    if (proposal.votingEndsAt.getTime() <= Date.now()) {
      await this.resolveIfDue(proposal, group.members.length);
      throw new ConflictException("The voting window for this proposal has ended.");
    }

    await this.prisma.governanceVote.upsert({
      where: { proposalId_userId: { proposalId, userId } },
      update: { vote: dto.vote },
      create: { proposalId, userId, vote: dto.vote }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "GOVERNANCE_VOTE_CAST",
      targetType: "GovernanceProposal",
      targetId: proposalId,
      metadata: { groupId: proposal.groupId, vote: dto.vote }
    });

    const refreshed = await this.getProposalOrThrow(proposalId);
    const resolved = await this.resolveIfDue(refreshed, group.members.length);

    return {
      proposal: this.toPublicProposal(resolved),
      nextStep: resolved.state === "OPEN" ? "AWAIT_RESOLUTION" : "PROPOSAL_RESOLVED"
    };
  }

  async extendVoting(proposalId: string, userId: string) {
    const proposal = await this.getProposalOrThrow(proposalId);
    const group = await this.getGroupWithMembers(proposal.groupId);
    this.assertGroupAdmin(group, userId);

    if (proposal.state !== "OPEN") {
      throw new ConflictException("Only open proposals can be extended.");
    }
    if (proposal.extensionCount >= MAX_EXTENSIONS) {
      throw new BadRequestException("This proposal has already used its maximum extensions.");
    }

    const extended = await this.prisma.governanceProposal.update({
      where: { id: proposalId },
      data: {
        votingEndsAt: new Date(proposal.votingEndsAt.getTime() + VOTING_WINDOW_MS[proposal.type]),
        extensionCount: proposal.extensionCount + 1
      },
      include: { votes: true }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "GOVERNANCE_PROPOSAL_EXTENDED",
      targetType: "GovernanceProposal",
      targetId: proposalId,
      metadata: {
        groupId: proposal.groupId,
        extensionCount: extended.extensionCount,
        votingEndsAt: extended.votingEndsAt.toISOString()
      }
    });

    return {
      proposal: this.toPublicProposal(extended),
      nextStep: "AWAIT_RESOLUTION"
    };
  }

  private async resolveIfDue(
    proposal: ProposalWithVotes,
    activeMemberCount: number
  ): Promise<ProposalWithVotes> {
    if (proposal.state !== "OPEN") {
      return proposal;
    }

    const votingEnded = proposal.votingEndsAt.getTime() <= Date.now();
    const approveVotes = proposal.votes.filter((vote) => vote.vote === "APPROVE").length;
    const votesCast = proposal.votes.length;
    const remainingVoters = activeMemberCount - votesCast;

    const allVoted = remainingVoters <= 0;
    const decisiveApprove = approveVotes >= proposal.quorumRequired;
    const decisiveReject = approveVotes + remainingVoters < proposal.quorumRequired;

    if (!votingEnded && !decisiveApprove && !decisiveReject && !allVoted) {
      return proposal;
    }

    const approved = approveVotes >= proposal.quorumRequired;

    const resolvedProposal = await this.prisma.governanceProposal.update({
      where: { id: proposal.id },
      data: {
        state: approved ? "APPROVED" : "REJECTED",
        resolvedAt: new Date()
      },
      include: { votes: true }
    });

    await this.auditService.record({
      action: approved ? "GOVERNANCE_PROPOSAL_APPROVED" : "GOVERNANCE_PROPOSAL_REJECTED",
      targetType: "GovernanceProposal",
      targetId: proposal.id,
      metadata: {
        groupId: proposal.groupId,
        approveVotes,
        totalVotes: proposal.votes.length,
        quorumRequired: proposal.quorumRequired
      }
    });

    if (proposal.type === "MEMBER_EXIT") {
      await this.resolveMemberExitOutcome(proposal, approved);
      return resolvedProposal;
    }

    if (approved) {
      await this.applyPayoutOrder(proposal);
    }

    const group = await this.prisma.group.findUnique({
      where: { id: proposal.groupId },
      include: { members: { where: { status: "ACTIVE" } } }
    });
    await Promise.all(
      (group?.members ?? []).map((member) =>
        this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "GOVERNANCE",
          templateKey: "GOVERNANCE_VOTE_COMPLETED",
          variables: { outcome: approved ? "approved" : "rejected" },
          metadata: { groupId: proposal.groupId, proposalId: proposal.id, outcome: approved ? "APPROVED" : "REJECTED" }
        })
      )
    );

    return resolvedProposal;
  }

  /**
   * Approve = continue without the member (member is removed, future cycle
   * order is recalculated, the paused cycle resumes). Reject = terminate the
   * group; the paused cycle stays frozen in MEMBER_EXIT_REVIEW since the
   * group is cancelled and no further cycle action should be possible.
   */
  private async resolveMemberExitOutcome(proposal: GovernanceProposal, approved: boolean) {
    const payload = proposal.payload as MemberExitPayload;
    const allMembersBeforeChange = await this.prisma.group.findUnique({
      where: { id: proposal.groupId },
      include: { members: { where: { status: "ACTIVE" } } }
    });
    const targetName = payload.targetUserName ?? payload.targetUserId;

    if (approved) {
      await this.prisma.groupMember.updateMany({
        where: { groupId: proposal.groupId, userId: payload.targetUserId },
        data: { status: "REMOVED" }
      });
      await this.recalculatePayoutOrderAfterRemoval(proposal.groupId, payload.targetUserId);

      if (payload.pausedCycleId && payload.pausedCyclePreviousState) {
        await this.prisma.contributionCycle.update({
          where: { id: payload.pausedCycleId },
          data: { state: payload.pausedCyclePreviousState as CycleState }
        });
      }

      await this.auditService.record({
        action: "MEMBER_EXIT_MEMBER_REMOVED",
        targetType: "GroupMember",
        targetId: payload.targetUserId,
        metadata: { groupId: proposal.groupId, reason: payload.reason }
      });
    } else {
      await this.prisma.group.update({
        where: { id: proposal.groupId },
        data: { status: "CANCELLED" }
      });

      await this.auditService.record({
        action: "GROUP_TERMINATED",
        targetType: "Group",
        targetId: proposal.groupId,
        metadata: { groupId: proposal.groupId, reason: payload.reason, targetUserId: payload.targetUserId }
      });
    }

    await Promise.all(
      (allMembersBeforeChange?.members ?? []).map((member) =>
        this.notificationsService.createFromTemplate({
          userId: member.userId,
          type: "GOVERNANCE",
          templateKey: "MEMBER_EXIT_RESOLVED",
          variables: {
            memberName: targetName,
            outcome: approved ? "member removed" : "group terminated"
          },
          metadata: {
            groupId: proposal.groupId,
            proposalId: proposal.id,
            targetUserId: payload.targetUserId,
            outcome: approved ? "MEMBER_REMOVED" : "GROUP_TERMINATED"
          }
        })
      )
    );
  }

  private async recalculatePayoutOrderAfterRemoval(groupId: string, removedUserId: string) {
    const remainingMembers = await this.prisma.groupMember.findMany({
      where: { groupId, status: "ACTIVE", userId: { not: removedUserId } },
      orderBy: [{ payoutOrder: "asc" }, { joinedAt: "asc" }]
    });

    await this.prisma.$transaction(
      remainingMembers.map((member, index) =>
        this.prisma.groupMember.update({
          where: { id: member.id },
          data: { payoutOrder: index + 1 }
        })
      )
    );
  }

  private async applyPayoutOrder(proposal: GovernanceProposal) {
    const payload = proposal.payload as { proposedOrder?: string[] };
    const proposedOrder = payload.proposedOrder ?? [];
    const lockedCount = await this.countLockedCycles(proposal.groupId);

    await this.prisma.$transaction(
      proposedOrder.map((memberUserId, index) =>
        this.prisma.groupMember.updateMany({
          where: { groupId: proposal.groupId, userId: memberUserId, status: "ACTIVE" },
          data: { payoutOrder: lockedCount + index + 1 }
        })
      )
    );
  }

  /**
   * A member's payout slot is locked the moment a cycle is created for them
   * (not just when the payout completes) — recipientUserId is fixed at cycle
   * creation, so a reorder must never touch members who already have a cycle.
   */
  private async getLockedRecipientIds(groupId: string) {
    const existingCycles = await this.prisma.contributionCycle.findMany({
      where: { groupId },
      select: { recipientUserId: true }
    });
    return new Set(existingCycles.map((cycle) => cycle.recipientUserId));
  }

  private async countLockedCycles(groupId: string) {
    return this.prisma.contributionCycle.count({ where: { groupId } });
  }

  private assertProposedOrderIsPermutation(activeMemberIds: string[], proposedOrder: string[]) {
    if (proposedOrder.length !== activeMemberIds.length) {
      throw new BadRequestException("The proposed order must include every active member exactly once.");
    }
    const activeSet = new Set(activeMemberIds);
    const proposedSet = new Set(proposedOrder);
    if (proposedSet.size !== proposedOrder.length || activeSet.size !== proposedSet.size) {
      throw new BadRequestException("The proposed order must include every active member exactly once.");
    }
    for (const memberId of proposedOrder) {
      if (!activeSet.has(memberId)) {
        throw new BadRequestException("The proposed order must include every active member exactly once.");
      }
    }
  }

  private async getProposalOrThrow(proposalId: string) {
    const proposal = await this.prisma.governanceProposal.findUnique({
      where: { id: proposalId },
      include: { votes: true }
    });
    if (!proposal) {
      throw new NotFoundException("Governance proposal not found.");
    }
    return proposal;
  }

  private async getGroupWithMembers(groupId: string) {
    const group = await this.prisma.group.findUnique({
      where: { id: groupId },
      include: { members: { where: { status: "ACTIVE" } } }
    });
    if (!group) {
      throw new NotFoundException("Group not found.");
    }
    return group;
  }

  private async getActiveGroupWithMembers(groupId: string, allowPreStartVoting = false) {
    const group = await this.getGroupWithMembers(groupId);
    const isPreStartVote = allowPreStartVoting && group.status === "OPEN" && group.payoutOrderMethod === "VOTING_BASED";
    if (group.status !== "ACTIVE" && !isPreStartVote) {
      throw new BadRequestException(
        allowPreStartVoting
          ? "Governance proposals can only be created for active groups, or for open groups using the voting-based payout order method."
          : "Governance proposals can only be created for active groups."
      );
    }
    return group;
  }

  private assertGroupMember(group: { members: Array<{ userId: string }> }, userId: string) {
    if (!group.members.some((member) => member.userId === userId)) {
      throw new ForbiddenException("You are not an active member of this group.");
    }
  }

  private assertGroupAdmin(group: { members: Array<{ userId: string; role: string }> }, userId: string) {
    const isAdmin = group.members.some((member) => member.userId === userId && member.role === "ADMIN");
    if (!isAdmin) {
      throw new ForbiddenException("Only the group admin can perform this action.");
    }
  }

  private toPublicProposal(proposal: ProposalWithVotes) {
    const payload = proposal.payload as Partial<PayoutOrderPayload & MemberExitPayload>;
    const approveVotes = proposal.votes.filter((vote) => vote.vote === "APPROVE").length;
    const rejectVotes = proposal.votes.filter((vote) => vote.vote === "REJECT").length;

    return {
      id: proposal.id,
      groupId: proposal.groupId,
      proposedById: proposal.proposedById,
      type: proposal.type,
      state: proposal.state,
      proposedOrder: payload.proposedOrder ?? [],
      targetUserId: payload.targetUserId ?? null,
      targetUserName: payload.targetUserName ?? null,
      reason: payload.reason ?? null,
      quorumRequired: proposal.quorumRequired,
      votingStartsAt: proposal.votingStartsAt.toISOString(),
      votingEndsAt: proposal.votingEndsAt.toISOString(),
      extensionCount: proposal.extensionCount,
      createdAt: proposal.createdAt.toISOString(),
      resolvedAt: proposal.resolvedAt?.toISOString() ?? null,
      tally: {
        approve: approveVotes,
        reject: rejectVotes,
        totalVotes: proposal.votes.length
      },
      votes: proposal.votes.map((vote) => ({
        userId: vote.userId,
        vote: vote.vote,
        createdAt: vote.createdAt.toISOString()
      }))
    };
  }
}
