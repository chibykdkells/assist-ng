import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CooperativeGovernanceService } from "./cooperative-governance.service";
import { CooperativesService } from "./cooperatives.service";
import { BulkAddCooperativeMembersDto } from "./dto/bulk-add-cooperative-members.dto";
import { CastCooperativeVoteDto } from "./dto/cast-cooperative-vote.dto";
import { CreateCooperativeDto } from "./dto/create-cooperative.dto";
import { CreateCooperativeInvitationDto } from "./dto/create-cooperative-invitation.dto";
import { InviteCooperativeMemberDto } from "./dto/invite-cooperative-member.dto";
import { ProposeCooperativeActionDto } from "./dto/propose-cooperative-action.dto";
import { RespondCooperativeInvitationDto } from "./dto/respond-cooperative-invitation.dto";

@Controller("cooperatives")
@UseGuards(AuthGuard)
export class CooperativesController {
  constructor(
    private readonly cooperativesService: CooperativesService,
    private readonly cooperativeGovernanceService: CooperativeGovernanceService
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateCooperativeDto
  ) {
    return ok(await this.cooperativesService.create(user.sub, body));
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.cooperativesService.list(user.sub));
  }

  @Get("invitations/mine")
  async listMyInvitations(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.cooperativesService.listMyInvitations(user.sub));
  }

  @Post("invitations/:invitationId/respond")
  async respondToInvitation(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("invitationId") invitationId: string,
    @Body() body: RespondCooperativeInvitationDto
  ) {
    return ok(await this.cooperativesService.respondToInvitation(invitationId, user.sub, body));
  }

  @Post("proposals/:proposalId/vote")
  async castProposalVote(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("proposalId") proposalId: string,
    @Body() body: CastCooperativeVoteDto
  ) {
    return ok(await this.cooperativeGovernanceService.castVote(proposalId, user.sub, body));
  }

  @Get(":id")
  async detail(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.cooperativesService.detail(id, user.sub));
  }

  @Post(":id/members")
  async addMember(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: InviteCooperativeMemberDto
  ) {
    return ok(await this.cooperativesService.addMember(id, user.sub, body));
  }

  @Post(":id/members/bulk")
  async bulkAddMembers(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: BulkAddCooperativeMembersDto
  ) {
    return ok(await this.cooperativesService.bulkAddMembers(id, user.sub, body));
  }

  @Post(":id/members/:memberId/promote")
  async promoteMember(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Param("memberId") memberId: string
  ) {
    return ok(await this.cooperativesService.promoteMember(id, user.sub, memberId));
  }

  @Post(":id/governance/demote")
  async proposeDemotion(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: ProposeCooperativeActionDto
  ) {
    return ok(await this.cooperativeGovernanceService.propose(id, user.sub, "ADMIN_DEMOTION", body));
  }

  @Post(":id/governance/remove")
  async proposeRemoval(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: ProposeCooperativeActionDto
  ) {
    return ok(await this.cooperativeGovernanceService.propose(id, user.sub, "MEMBER_REMOVAL", body));
  }

  @Get(":id/governance/proposals")
  async listProposals(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.cooperativeGovernanceService.listForCooperative(id, user.sub));
  }

  @Post(":id/invitations")
  async inviteMember(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: CreateCooperativeInvitationDto
  ) {
    return ok(await this.cooperativesService.inviteMember(id, user.sub, body));
  }

  @Get(":id/audit-logs")
  async getAuditLogs(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.cooperativesService.getCooperativeAuditLogs(id, user.sub));
  }
}
