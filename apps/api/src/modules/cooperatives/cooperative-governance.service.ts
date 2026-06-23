import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { CooperativeProposal, CooperativeProposalType, CooperativeProposalVote } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CastCooperativeVoteDto } from "./dto/cast-cooperative-vote.dto";
import { ProposeCooperativeActionDto } from "./dto/propose-cooperative-action.dto";

const VOTING_WINDOW_MS = 48 * 60 * 60 * 1000;

type ProposalWithVotes = CooperativeProposal & { votes: CooperativeProposalVote[] };

/**
 * Governs the two consequential cooperative-membership actions that a
 * single admin should not be able to do unilaterally: demoting a fellow
 * admin, or removing a member outright. Promotion stays a direct action
 * on CooperativesService since it's purely additive and low-risk.
 * Mirrors the Group-level GovernanceService pattern, but the voting body
 * is the cooperative's current admins rather than its full membership.
 */
@Injectable()
export class CooperativeGovernanceService {
  constructor(
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService
  ) {}

  async propose(
    cooperativeId: string,
    proposerUserId: string,
    type: CooperativeProposalType,
    dto: ProposeCooperativeActionDto
  ) {
    const admins = await this.getActiveAdmins(cooperativeId);
    if (!admins.some((admin) => admin.userId === proposerUserId)) {
      throw new ForbiddenException("Only a cooperative admin can propose this action.");
    }

    const target = await this.prisma.cooperativeMember.findUnique({ where: { id: dto.targetMemberId } });
    if (!target || target.cooperativeId !== cooperativeId || target.status !== "ACTIVE") {
      throw new BadRequestException("Target is not an active member of this cooperative.");
    }

    if (type === "ADMIN_DEMOTION") {
      if (target.role !== "ADMIN") {
        throw new BadRequestException("Target member is not currently an admin.");
      }
      if (admins.length < 2) {
        throw new BadRequestException("Cannot demote the sole remaining admin — promote another member first.");
      }
    }
    if (type === "MEMBER_REMOVAL" && target.role === "ADMIN" && admins.length < 2) {
      throw new BadRequestException("Cannot remove the sole remaining admin — promote another member first.");
    }

    const existingOpenProposal = await this.prisma.cooperativeProposal.findFirst({
      where: { cooperativeId, targetMemberId: dto.targetMemberId, state: "OPEN" }
    });
    if (existingOpenProposal) {
      throw new ConflictException("There is already an open proposal targeting this member.");
    }

    const quorumRequired = Math.floor(admins.length / 2) + 1;
    const votingEndsAt = new Date(Date.now() + VOTING_WINDOW_MS);

    const proposal = await this.prisma.cooperativeProposal.create({
      data: {
        cooperativeId,
        proposedById: proposerUserId,
        targetMemberId: dto.targetMemberId,
        type,
        reason: dto.reason,
        quorumRequired,
        votingEndsAt
      },
      include: { votes: true }
    });

    await this.auditService.record({
      actorUserId: proposerUserId,
      action: "COOPERATIVE_GOVERNANCE_PROPOSAL_CREATED",
      targetType: "CooperativeProposal",
      targetId: proposal.id,
      metadata: { cooperativeId, type, targetMemberId: dto.targetMemberId, quorumRequired }
    });

    await Promise.all(
      admins
        .filter((admin) => admin.userId !== proposerUserId)
        .map((admin) =>
          this.notificationsService.create({
            userId: admin.userId,
            type: "SYSTEM",
            title: "Cooperative governance vote open",
            body: `A vote to ${type === "ADMIN_DEMOTION" ? "demote an admin" : "remove a member"} is open and needs your vote.`,
            metadata: { cooperativeId, proposalId: proposal.id }
          })
        )
    );

    return {
      proposal: this.toPublicProposal(proposal),
      nextStep: "VOTE_OPEN"
    };
  }

  async castVote(proposalId: string, userId: string, dto: CastCooperativeVoteDto) {
    const proposal = await this.getProposalOrThrow(proposalId);
    const admins = await this.getActiveAdmins(proposal.cooperativeId);
    if (!admins.some((admin) => admin.userId === userId)) {
      throw new ForbiddenException("Only a cooperative admin can vote on this proposal.");
    }
    if (proposal.state !== "OPEN") {
      throw new ConflictException("This proposal is no longer open for voting.");
    }
    if (proposal.votingEndsAt.getTime() <= Date.now()) {
      await this.resolveIfDue(proposal, admins.length);
      throw new ConflictException("The voting window for this proposal has ended.");
    }

    await this.prisma.cooperativeProposalVote.upsert({
      where: { proposalId_userId: { proposalId, userId } },
      update: { vote: dto.vote },
      create: { proposalId, userId, vote: dto.vote }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "COOPERATIVE_GOVERNANCE_VOTE_CAST",
      targetType: "CooperativeProposal",
      targetId: proposalId,
      metadata: { cooperativeId: proposal.cooperativeId, vote: dto.vote }
    });

    const refreshed = await this.getProposalOrThrow(proposalId);
    const resolved = await this.resolveIfDue(refreshed, admins.length);

    return {
      proposal: this.toPublicProposal(resolved),
      nextStep: resolved.state === "OPEN" ? "AWAIT_RESOLUTION" : "PROPOSAL_RESOLVED"
    };
  }

  async listForCooperative(cooperativeId: string, userId: string) {
    const member = await this.prisma.cooperativeMember.findFirst({
      where: { cooperativeId, userId, status: "ACTIVE" }
    });
    if (!member) {
      throw new ForbiddenException("You are not a member of this cooperative.");
    }

    const proposals = await this.prisma.cooperativeProposal.findMany({
      where: { cooperativeId },
      include: { votes: true },
      orderBy: { createdAt: "desc" }
    });

    return { proposals: proposals.map((proposal) => this.toPublicProposal(proposal)) };
  }

  private async getActiveAdmins(cooperativeId: string) {
    return this.prisma.cooperativeMember.findMany({
      where: { cooperativeId, role: "ADMIN", status: "ACTIVE" }
    });
  }

  private async getProposalOrThrow(proposalId: string) {
    const proposal = await this.prisma.cooperativeProposal.findUnique({
      where: { id: proposalId },
      include: { votes: true }
    });
    if (!proposal) {
      throw new NotFoundException("Proposal not found.");
    }
    return proposal;
  }

  private async resolveIfDue(proposal: ProposalWithVotes, adminCount: number) {
    if (proposal.state !== "OPEN") {
      return proposal;
    }

    const approveCount = proposal.votes.filter((vote) => vote.vote === "APPROVE").length;
    const rejectCount = proposal.votes.filter((vote) => vote.vote === "REJECT").length;
    const expired = proposal.votingEndsAt.getTime() <= Date.now();
    const stillPossibleToApprove = adminCount - rejectCount >= proposal.quorumRequired;

    if (approveCount >= proposal.quorumRequired) {
      return this.finalize(proposal, "APPROVED");
    }
    if (!stillPossibleToApprove || expired) {
      return this.finalize(proposal, expired && approveCount < proposal.quorumRequired ? "EXPIRED" : "REJECTED");
    }
    return proposal;
  }

  private async finalize(proposal: ProposalWithVotes, state: "APPROVED" | "REJECTED" | "EXPIRED") {
    const updated = await this.prisma.cooperativeProposal.update({
      where: { id: proposal.id },
      data: { state, resolvedAt: new Date() },
      include: { votes: true }
    });

    if (state === "APPROVED") {
      if (proposal.type === "ADMIN_DEMOTION") {
        await this.prisma.cooperativeMember.update({
          where: { id: proposal.targetMemberId },
          data: { role: "MEMBER" }
        });
      } else {
        await this.prisma.cooperativeMember.update({
          where: { id: proposal.targetMemberId },
          data: { status: "REMOVED" }
        });
      }
    }

    const target = await this.prisma.cooperativeMember.findUnique({ where: { id: proposal.targetMemberId } });

    await this.auditService.record({
      actorUserId: undefined,
      action: state === "APPROVED" ? "COOPERATIVE_GOVERNANCE_PROPOSAL_APPROVED" : "COOPERATIVE_GOVERNANCE_PROPOSAL_REJECTED",
      targetType: "CooperativeProposal",
      targetId: proposal.id,
      metadata: { cooperativeId: proposal.cooperativeId, type: proposal.type, finalState: state }
    });

    if (target) {
      await this.notificationsService.create({
        userId: target.userId,
        type: "SYSTEM",
        title: state === "APPROVED" ? "Cooperative governance vote resolved" : "Cooperative governance vote closed",
        body:
          state === "APPROVED"
            ? proposal.type === "ADMIN_DEMOTION"
              ? "Cooperative admins voted to remove your admin role."
              : "Cooperative admins voted to remove you from the cooperative."
            : "A governance vote concerning your membership closed without enough support to take effect.",
        metadata: { cooperativeId: proposal.cooperativeId, proposalId: proposal.id }
      });
    }

    return updated;
  }

  private toPublicProposal(proposal: ProposalWithVotes) {
    return {
      id: proposal.id,
      cooperativeId: proposal.cooperativeId,
      proposedById: proposal.proposedById,
      targetMemberId: proposal.targetMemberId,
      type: proposal.type,
      state: proposal.state,
      reason: proposal.reason,
      quorumRequired: proposal.quorumRequired,
      votingEndsAt: proposal.votingEndsAt.toISOString(),
      createdAt: proposal.createdAt.toISOString(),
      resolvedAt: proposal.resolvedAt?.toISOString() ?? null,
      approveCount: proposal.votes.filter((vote) => vote.vote === "APPROVE").length,
      rejectCount: proposal.votes.filter((vote) => vote.vote === "REJECT").length,
      votes: proposal.votes.map((vote) => ({ userId: vote.userId, vote: vote.vote }))
    };
  }
}
