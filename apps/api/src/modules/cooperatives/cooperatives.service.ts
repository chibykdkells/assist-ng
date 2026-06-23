import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { BulkAddCooperativeMembersDto } from "./dto/bulk-add-cooperative-members.dto";
import { CreateCooperativeDto } from "./dto/create-cooperative.dto";
import { CreateCooperativeInvitationDto } from "./dto/create-cooperative-invitation.dto";
import { InviteCooperativeMemberDto } from "./dto/invite-cooperative-member.dto";
import { RejectCooperativeDto } from "./dto/reject-cooperative.dto";
import { RespondCooperativeInvitationDto } from "./dto/respond-cooperative-invitation.dto";

@Injectable()
export class CooperativesService {
  constructor(
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService
  ) {}

  async create(userId: string, dto: CreateCooperativeDto) {
    const existingRegistration = await this.prisma.cooperative.findUnique({
      where: { registrationNumber: dto.registrationNumber }
    });
    if (existingRegistration) {
      throw new ConflictException("A cooperative with this registration number already exists.");
    }

    const cooperative = await this.prisma.cooperative.create({
      data: {
        name: dto.name,
        description: dto.description,
        legalName: dto.legalName,
        registrationNumber: dto.registrationNumber,
        tin: dto.tin,
        registrationCertificateReference: dto.registrationCertificateReference,
        createdById: userId,
        members: {
          create: {
            userId,
            role: "ADMIN"
          }
        }
      },
      include: this.cooperativeInclude()
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "COOPERATIVE_CREATED",
      targetType: "Cooperative",
      targetId: cooperative.id,
      metadata: { name: cooperative.name, registrationNumber: cooperative.registrationNumber }
    });

    return {
      cooperative: this.toPublicCooperative(cooperative),
      nextStep: "PENDING_VERIFICATION"
    };
  }

  async list(userId: string) {
    const cooperatives = await this.prisma.cooperative.findMany({
      where: { members: { some: { userId, status: "ACTIVE" } } },
      include: this.cooperativeInclude(),
      orderBy: { createdAt: "desc" }
    });

    return {
      cooperatives: cooperatives.map((cooperative) => this.toPublicCooperative(cooperative))
    };
  }

  async detail(cooperativeId: string, userId: string) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeMember(cooperative, userId);

    const groups = await this.prisma.group.findMany({
      where: { cooperativeId },
      select: {
        id: true,
        name: true,
        status: true,
        memberCap: true,
        contributionAmount: true,
        contributionFrequency: true,
        _count: { select: { members: true } }
      },
      orderBy: { createdAt: "desc" }
    });

    const invitations = await this.prisma.cooperativeInvitation.findMany({
      where: { cooperativeId, status: "PENDING" },
      include: { invitedUser: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: "desc" }
    });

    const summary = await this.computeFinancialSummary(groups.map((group) => group.id));

    return {
      cooperative: this.toPublicCooperative(cooperative),
      currentUser: {
        isAdmin: cooperative.members.some((member) => member.userId === userId && member.role === "ADMIN")
      },
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        status: group.status,
        memberCount: group._count.members,
        memberCap: group.memberCap,
        contributionAmount: Number(group.contributionAmount),
        contributionFrequency: group.contributionFrequency
      })),
      pendingInvitations: invitations.map((invitation) => ({
        id: invitation.id,
        invitedUserId: invitation.invitedUserId,
        invitedUserName: `${invitation.invitedUser.firstName} ${invitation.invitedUser.lastName}`,
        invitedUserEmail: invitation.invitedUser.email,
        createdAt: invitation.createdAt.toISOString()
      })),
      summary
    };
  }

  /**
   * Aggregates financial/operational activity across all groups under a
   * cooperative — total collected, total paid out, active cycles, and a
   * group-status breakdown. Distinct from a single group's own
   * cycleSummary (computed in CyclesService) since this rolls up across
   * every group the cooperative owns, which a cooperative admin otherwise
   * has no single view of.
   */
  private async computeFinancialSummary(groupIds: string[]) {
    if (!groupIds.length) {
      return {
        totalGroups: 0,
        activeGroups: 0,
        completedGroups: 0,
        activeCycles: 0,
        totalCollected: 0,
        totalPaidOut: 0
      };
    }

    const [groupsByStatus, activeCycles, collectedPayments, completedPayouts] = await Promise.all([
      this.prisma.group.groupBy({
        by: ["status"],
        where: { id: { in: groupIds } },
        _count: { _all: true }
      }),
      this.prisma.contributionCycle.count({
        where: {
          groupId: { in: groupIds },
          state: { in: ["COLLECTING", "GRACE", "READY_TO_PAY", "PAYOUT_PENDING"] }
        }
      }),
      this.prisma.contributionPayment.aggregate({
        where: { groupId: { in: groupIds }, status: "PAID" },
        _sum: { amount: true }
      }),
      this.prisma.payout.aggregate({
        where: { groupId: { in: groupIds }, status: "COMPLETED" },
        _sum: { amount: true }
      })
    ]);

    const activeGroups = groupsByStatus.find((row) => row.status === "ACTIVE")?._count._all ?? 0;
    const completedGroups = groupsByStatus.find((row) => row.status === "COMPLETED")?._count._all ?? 0;

    return {
      totalGroups: groupIds.length,
      activeGroups,
      completedGroups,
      activeCycles,
      totalCollected: Number(collectedPayments._sum.amount ?? 0),
      totalPaidOut: Number(completedPayouts._sum.amount ?? 0)
    };
  }

  async addMember(cooperativeId: string, adminUserId: string, dto: InviteCooperativeMemberDto) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeAdmin(cooperative, adminUserId);

    const targetUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { id: true }
    });
    if (!targetUser) {
      throw new NotFoundException("User not found.");
    }

    const existing = cooperative.members.find((member) => member.userId === targetUser.id);
    if (existing && existing.status === "ACTIVE") {
      throw new ConflictException("User is already a member of this cooperative.");
    }

    const member = await this.prisma.cooperativeMember.upsert({
      where: { cooperativeId_userId: { cooperativeId, userId: targetUser.id } },
      update: { status: "ACTIVE", role: "MEMBER" },
      create: { cooperativeId, userId: targetUser.id, role: "MEMBER" },
      include: { user: { select: { firstName: true, lastName: true } } }
    });

    await this.auditService.record({
      actorUserId: adminUserId,
      action: "COOPERATIVE_MEMBER_ADDED",
      targetType: "CooperativeMember",
      targetId: member.id,
      metadata: { cooperativeId, addedUserId: targetUser.id }
    });

    return {
      member: this.toPublicMember(member),
      nextStep: "MEMBER_ADDED"
    };
  }

  /**
   * Multi-admin role management: promotion is direct and unilateral
   * (any current admin can grant admin rights to a fellow member) since
   * it's purely additive — it never reduces anyone's standing, so there's
   * no need for a vote. Demotion and removal are consequential and go
   * through CooperativeGovernanceService's proposal/vote flow instead.
   */
  async promoteMember(cooperativeId: string, adminUserId: string, targetMemberId: string) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeAdmin(cooperative, adminUserId);

    const target = cooperative.members.find((member) => member.id === targetMemberId);
    if (!target) {
      throw new NotFoundException("Target is not an active member of this cooperative.");
    }
    if (target.role === "ADMIN") {
      throw new ConflictException("This member is already an admin.");
    }

    const promoted = await this.prisma.cooperativeMember.update({
      where: { id: targetMemberId },
      data: { role: "ADMIN" },
      include: { user: { select: { firstName: true, lastName: true } } }
    });

    await this.auditService.record({
      actorUserId: adminUserId,
      action: "COOPERATIVE_MEMBER_PROMOTED",
      targetType: "CooperativeMember",
      targetId: targetMemberId,
      metadata: { cooperativeId, promotedUserId: promoted.userId }
    });

    await this.notificationsService.create({
      userId: promoted.userId,
      type: "SYSTEM",
      title: "You're now a cooperative admin",
      body: `You were promoted to admin of ${cooperative.name}.`,
      metadata: { cooperativeId }
    });

    return {
      member: this.toPublicMember(promoted),
      nextStep: "MEMBER_PROMOTED"
    };
  }

  /**
   * Invitation flow (distinct from addMember's direct add): creates a
   * pending CooperativeInvitation for an existing user, who must accept
   * it themselves via respondToInvitation(). Mirrors GroupInvitation.
   */
  async inviteMember(cooperativeId: string, adminUserId: string, dto: CreateCooperativeInvitationDto) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeAdmin(cooperative, adminUserId);

    const targetUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { id: true, firstName: true, lastName: true }
    });
    if (!targetUser) {
      throw new NotFoundException("User not found.");
    }

    if (cooperative.members.some((member) => member.userId === targetUser.id)) {
      throw new ConflictException("User is already a member of this cooperative.");
    }

    const invitation = await this.prisma.cooperativeInvitation.upsert({
      where: { cooperativeId_invitedUserId: { cooperativeId, invitedUserId: targetUser.id } },
      update: { status: "PENDING", message: dto.message ?? null, invitedById: adminUserId, respondedAt: null },
      create: { cooperativeId, invitedUserId: targetUser.id, invitedById: adminUserId, message: dto.message }
    });

    await this.auditService.record({
      actorUserId: adminUserId,
      action: "COOPERATIVE_INVITATION_CREATED",
      targetType: "CooperativeInvitation",
      targetId: invitation.id,
      metadata: { cooperativeId, invitedUserId: targetUser.id }
    });

    await this.notificationsService.create({
      userId: targetUser.id,
      type: "SYSTEM",
      title: "Cooperative invitation",
      body: `You have been invited to join ${cooperative.name}.`,
      metadata: { cooperativeId, invitationId: invitation.id }
    });

    return {
      invitation: this.toPublicInvitation(invitation),
      nextStep: "INVITATION_SENT"
    };
  }

  async listMyInvitations(userId: string) {
    const invitations = await this.prisma.cooperativeInvitation.findMany({
      where: { invitedUserId: userId, status: "PENDING" },
      include: { cooperative: { select: { name: true } } },
      orderBy: { createdAt: "desc" }
    });

    return {
      invitations: invitations.map((invitation) => ({
        ...this.toPublicInvitation(invitation),
        cooperativeName: invitation.cooperative.name
      }))
    };
  }

  async respondToInvitation(invitationId: string, userId: string, dto: RespondCooperativeInvitationDto) {
    const invitation = await this.prisma.cooperativeInvitation.findUnique({ where: { id: invitationId } });
    if (!invitation) {
      throw new NotFoundException("Invitation not found.");
    }
    if (invitation.invitedUserId !== userId) {
      throw new ForbiddenException("This invitation was not sent to you.");
    }
    if (invitation.status !== "PENDING") {
      throw new ConflictException("This invitation has already been responded to.");
    }

    const updated = await this.prisma.cooperativeInvitation.update({
      where: { id: invitationId },
      data: { status: dto.status, respondedAt: new Date() }
    });

    if (dto.status === "ACCEPTED") {
      await this.prisma.cooperativeMember.upsert({
        where: { cooperativeId_userId: { cooperativeId: invitation.cooperativeId, userId } },
        update: { status: "ACTIVE" },
        create: { cooperativeId: invitation.cooperativeId, userId, role: "MEMBER" }
      });
    }

    await this.auditService.record({
      actorUserId: userId,
      action: dto.status === "ACCEPTED" ? "COOPERATIVE_INVITATION_ACCEPTED" : "COOPERATIVE_INVITATION_DECLINED",
      targetType: "CooperativeInvitation",
      targetId: invitation.id,
      metadata: { cooperativeId: invitation.cooperativeId }
    });

    return {
      invitation: this.toPublicInvitation(updated),
      nextStep: dto.status === "ACCEPTED" ? "JOINED_COOPERATIVE" : "INVITATION_DECLINED"
    };
  }

  /**
   * Bulk-onboards a member list: for emails that already have an
   * account, adds them directly (skipping the invitation step, since an
   * admin uploading a verified member list is a stronger trust signal
   * than a cold invite). For emails with no account, creates one with a
   * generated temporary password — returned only in this response, never
   * logged, since there is no real email/SMS delivery in this system to
   * communicate it any other way.
   */
  async bulkAddMembers(cooperativeId: string, adminUserId: string, dto: BulkAddCooperativeMembersDto) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeAdmin(cooperative, adminUserId);

    const results: Array<{
      email: string;
      status: "added" | "already_member" | "account_created_and_added" | "failed";
      temporaryPassword?: string;
      reason?: string;
    }> = [];

    for (const entry of dto.members) {
      const email = entry.email.toLowerCase();
      try {
        let user = await this.prisma.user.findUnique({ where: { email } });
        let temporaryPassword: string | undefined;

        if (!user) {
          const existingPhone = await this.prisma.user.findUnique({ where: { phone: entry.phone } });
          if (existingPhone) {
            results.push({ email, status: "failed", reason: "Phone number already in use by another account." });
            continue;
          }

          temporaryPassword = randomBytes(6).toString("hex");
          const passwordHash = await bcrypt.hash(temporaryPassword, 12);
          user = await this.prisma.user.create({
            data: {
              email,
              phone: entry.phone,
              firstName: entry.firstName,
              lastName: entry.lastName,
              passwordHash,
              emailVerifiedAt: new Date(),
              phoneVerifiedAt: new Date()
            }
          });
        }

        const existingMembership = await this.prisma.cooperativeMember.findUnique({
          where: { cooperativeId_userId: { cooperativeId, userId: user.id } }
        });
        if (existingMembership && existingMembership.status === "ACTIVE") {
          results.push({ email, status: "already_member" });
          continue;
        }

        await this.prisma.cooperativeMember.upsert({
          where: { cooperativeId_userId: { cooperativeId, userId: user.id } },
          update: { status: "ACTIVE" },
          create: { cooperativeId, userId: user.id, role: "MEMBER" }
        });

        results.push({
          email,
          status: temporaryPassword ? "account_created_and_added" : "added",
          temporaryPassword
        });
      } catch {
        results.push({ email, status: "failed", reason: "Unexpected error processing this entry." });
      }
    }

    await this.auditService.record({
      actorUserId: adminUserId,
      action: "COOPERATIVE_BULK_MEMBERS_ADDED",
      targetType: "Cooperative",
      targetId: cooperativeId,
      metadata: {
        submitted: dto.members.length,
        added: results.filter((result) => result.status !== "failed").length,
        failed: results.filter((result) => result.status === "failed").length
      }
    });

    return { results };
  }

  /**
   * Platform-admin-only compliance review queue. Distinct from
   * CooperativeStatus (operational active/archived) — see
   * docs/34-slice-25-cooperative-legal-compliance-and-bulk-onboarding.md.
   */
  async listPendingVerification() {
    const cooperatives = await this.prisma.cooperative.findMany({
      where: { verificationStatus: "PENDING_VERIFICATION" },
      include: this.cooperativeInclude(),
      orderBy: { createdAt: "asc" }
    });

    return {
      cooperatives: cooperatives.map((cooperative) => this.toPublicCooperative(cooperative))
    };
  }

  /**
   * Platform-admin multi-cooperative oversight: every cooperative
   * (regardless of verification status) plus its financial summary, for
   * a single bird's-eye view. listPendingVerification() above stays
   * focused on the compliance queue; this is the broader oversight list.
   */
  async listAllForOversight() {
    const cooperatives = await this.prisma.cooperative.findMany({
      include: this.cooperativeInclude(),
      orderBy: { createdAt: "desc" }
    });

    const groupsByCooperative = await this.prisma.group.findMany({
      where: { cooperativeId: { in: cooperatives.map((cooperative) => cooperative.id) } },
      select: { id: true, cooperativeId: true }
    });

    const summaries = await Promise.all(
      cooperatives.map((cooperative) =>
        this.computeFinancialSummary(
          groupsByCooperative.filter((group) => group.cooperativeId === cooperative.id).map((group) => group.id)
        )
      )
    );

    return {
      cooperatives: cooperatives.map((cooperative, index) => ({
        cooperative: this.toPublicCooperative(cooperative),
        summary: summaries[index]
      }))
    };
  }

  async verify(cooperativeId: string, platformAdminUserId: string) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    if (cooperative.verificationStatus !== "PENDING_VERIFICATION") {
      throw new ConflictException("This cooperative is not pending verification.");
    }

    const updated = await this.prisma.cooperative.update({
      where: { id: cooperativeId },
      data: { verificationStatus: "VERIFIED", verifiedAt: new Date(), verifiedById: platformAdminUserId },
      include: this.cooperativeInclude()
    });

    await this.auditService.record({
      actorUserId: platformAdminUserId,
      action: "COOPERATIVE_VERIFIED",
      targetType: "Cooperative",
      targetId: cooperativeId,
      metadata: { name: cooperative.name }
    });

    await this.notificationsService.create({
      userId: cooperative.createdById,
      type: "SYSTEM",
      title: "Cooperative verified",
      body: `${cooperative.name} has been verified and is now fully active.`,
      metadata: { cooperativeId }
    });

    return { cooperative: this.toPublicCooperative(updated) };
  }

  async reject(cooperativeId: string, platformAdminUserId: string, dto: RejectCooperativeDto) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    if (cooperative.verificationStatus !== "PENDING_VERIFICATION") {
      throw new ConflictException("This cooperative is not pending verification.");
    }

    const updated = await this.prisma.cooperative.update({
      where: { id: cooperativeId },
      data: { verificationStatus: "REJECTED", rejectionReason: dto.reason, verifiedById: platformAdminUserId },
      include: this.cooperativeInclude()
    });

    await this.auditService.record({
      actorUserId: platformAdminUserId,
      action: "COOPERATIVE_REJECTED",
      targetType: "Cooperative",
      targetId: cooperativeId,
      metadata: { name: cooperative.name, reason: dto.reason }
    });

    await this.notificationsService.create({
      userId: cooperative.createdById,
      type: "SYSTEM",
      title: "Cooperative verification rejected",
      body: `${cooperative.name} was not verified: ${dto.reason}`,
      metadata: { cooperativeId, reason: dto.reason }
    });

    return { cooperative: this.toPublicCooperative(updated) };
  }

  /**
   * Per-cooperative admin scoping: a COOPERATIVE_ADMIN can see audit
   * activity for their own cooperative (creation, verification, members,
   * invitations, and groups created under it) without the platform-wide
   * visibility that GET /api/admin/audit-logs grants. This is additive —
   * it does not change the existing global admin endpoint.
   */
  async getCooperativeAuditLogs(cooperativeId: string, userId: string) {
    const cooperative = await this.getCooperativeOrThrow(cooperativeId);
    this.assertCooperativeAdmin(cooperative, userId);

    const groupIds = (
      await this.prisma.group.findMany({ where: { cooperativeId }, select: { id: true } })
    ).map((group) => group.id);

    const logs = await this.prisma.auditLog.findMany({
      where: {
        OR: [
          { targetType: "Cooperative", targetId: cooperativeId },
          { targetType: "CooperativeInvitation", metadata: { path: ["cooperativeId"], equals: cooperativeId } },
          { targetType: "CooperativeMember", metadata: { path: ["cooperativeId"], equals: cooperativeId } },
          { targetType: "CooperativeProposal", metadata: { path: ["cooperativeId"], equals: cooperativeId } },
          ...(groupIds.length ? [{ targetType: "Group", targetId: { in: groupIds } }] : [])
        ]
      },
      include: { actorUser: { select: { firstName: true, lastName: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return {
      auditLogs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        targetType: log.targetType,
        targetId: log.targetId,
        actorName: log.actorUser ? `${log.actorUser.firstName} ${log.actorUser.lastName}` : null,
        actorEmail: log.actorUser?.email ?? null,
        metadata: log.metadata,
        createdAt: log.createdAt.toISOString()
      }))
    };
  }

  private async getCooperativeOrThrow(cooperativeId: string) {
    const cooperative = await this.prisma.cooperative.findUnique({
      where: { id: cooperativeId },
      include: this.cooperativeInclude()
    });
    if (!cooperative) {
      throw new NotFoundException("Cooperative not found.");
    }
    return cooperative;
  }

  private cooperativeInclude() {
    return {
      members: {
        where: { status: "ACTIVE" as const },
        include: { user: { select: { firstName: true, lastName: true } } }
      }
    };
  }

  private assertCooperativeMember(
    cooperative: { members: Array<{ userId: string }> },
    userId: string
  ) {
    if (!cooperative.members.some((member) => member.userId === userId)) {
      throw new ForbiddenException("You are not a member of this cooperative.");
    }
  }

  private assertCooperativeAdmin(
    cooperative: { members: Array<{ userId: string; role: string }> },
    userId: string
  ) {
    const isAdmin = cooperative.members.some((member) => member.userId === userId && member.role === "ADMIN");
    if (!isAdmin) {
      throw new ForbiddenException("Only a cooperative admin can perform this action.");
    }
  }

  private toPublicCooperative(cooperative: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    legalName: string;
    registrationNumber: string;
    tin: string;
    registrationCertificateReference: string;
    verificationStatus: string;
    verifiedAt: Date | null;
    rejectionReason: string | null;
    createdById: string;
    createdAt: Date;
    members: Array<{
      id: string;
      userId: string;
      role: string;
      status: string;
      joinedAt: Date;
      user: { firstName: string; lastName: string };
    }>;
  }) {
    return {
      id: cooperative.id,
      name: cooperative.name,
      description: cooperative.description,
      status: cooperative.status,
      legalName: cooperative.legalName,
      registrationNumber: cooperative.registrationNumber,
      tin: cooperative.tin,
      registrationCertificateReference: cooperative.registrationCertificateReference,
      verificationStatus: cooperative.verificationStatus,
      verifiedAt: cooperative.verifiedAt?.toISOString() ?? null,
      rejectionReason: cooperative.rejectionReason,
      createdById: cooperative.createdById,
      createdAt: cooperative.createdAt.toISOString(),
      memberCount: cooperative.members.length,
      members: cooperative.members.map((member) => this.toPublicMember(member))
    };
  }

  private toPublicMember(member: {
    id: string;
    userId: string;
    role: string;
    status: string;
    joinedAt: Date;
    user: { firstName: string; lastName: string };
  }) {
    return {
      id: member.id,
      userId: member.userId,
      role: member.role,
      status: member.status,
      joinedAt: member.joinedAt.toISOString(),
      name: `${member.user.firstName} ${member.user.lastName}`
    };
  }

  private toPublicInvitation(invitation: {
    id: string;
    cooperativeId: string;
    invitedUserId: string;
    invitedById: string;
    status: string;
    message: string | null;
    createdAt: Date;
    respondedAt: Date | null;
  }) {
    return {
      id: invitation.id,
      cooperativeId: invitation.cooperativeId,
      invitedUserId: invitation.invitedUserId,
      invitedById: invitation.invitedById,
      status: invitation.status,
      message: invitation.message,
      createdAt: invitation.createdAt.toISOString(),
      respondedAt: invitation.respondedAt?.toISOString() ?? null
    };
  }
}
