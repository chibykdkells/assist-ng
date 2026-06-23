import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CastVoteDto } from "./dto/cast-vote.dto";
import { CreateMemberExitProposalDto } from "./dto/create-member-exit-proposal.dto";
import { CreateProposalDto } from "./dto/create-proposal.dto";
import { GovernanceService } from "./governance.service";

@Controller()
@UseGuards(AuthGuard)
export class GovernanceController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Post("groups/:groupId/governance/proposals")
  async createProposal(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("groupId") groupId: string,
    @Body() body: CreateProposalDto
  ) {
    return ok(await this.governanceService.createProposal(groupId, user.sub, body));
  }

  @Post("groups/:groupId/governance/member-exit-proposals")
  async createMemberExitProposal(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("groupId") groupId: string,
    @Body() body: CreateMemberExitProposalDto
  ) {
    return ok(await this.governanceService.createMemberExitProposal(groupId, user.sub, body));
  }

  @Get("groups/:groupId/governance/proposals")
  async listProposals(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("groupId") groupId: string
  ) {
    return ok(await this.governanceService.listProposals(groupId, user.sub));
  }

  @Get("governance/proposals/:proposalId")
  async getProposal(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("proposalId") proposalId: string
  ) {
    return ok(await this.governanceService.getProposal(proposalId, user.sub));
  }

  @Post("governance/proposals/:proposalId/votes")
  async castVote(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("proposalId") proposalId: string,
    @Body() body: CastVoteDto
  ) {
    return ok(await this.governanceService.castVote(proposalId, user.sub, body));
  }

  @Post("governance/proposals/:proposalId/extend")
  async extendVoting(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("proposalId") proposalId: string
  ) {
    return ok(await this.governanceService.extendVoting(proposalId, user.sub));
  }
}
