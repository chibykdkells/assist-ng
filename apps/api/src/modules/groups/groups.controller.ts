import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CommunityTrustSignalDto } from "./dto/community-trust-signal.dto";
import { CreateGroupDto } from "./dto/create-group.dto";
import { InviteMemberDto } from "./dto/invite-member.dto";
import { JoinRequestDto } from "./dto/join-request.dto";
import { JoinConsentDto } from "./dto/join-consent.dto";
import { ReviewJoinRequestDto } from "./dto/review-join-request.dto";
import { StartGroupDto } from "./dto/start-group.dto";
import { GroupsService } from "./groups.service";

@Controller("groups")
@UseGuards(AuthGuard, RolesGuard)
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateGroupDto
  ) {
    return ok(await this.groupsService.create(user.sub, body));
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.groupsService.list(user.sub));
  }

  @Get(":id")
  async detail(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.groupsService.detail(id, user.sub));
  }

  @Post(":id/join-consent")
  async consent(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: JoinConsentDto
  ) {
    return ok(await this.groupsService.consent(id, user.sub, body));
  }

  @Post(":id/join")
  async join(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.groupsService.join(id, user.sub));
  }

  @Post(":id/invitations")
  async invite(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: InviteMemberDto
  ) {
    return ok(await this.groupsService.invite(id, user.sub, body));
  }

  @Post(":id/join-requests")
  async requestToJoin(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: JoinRequestDto
  ) {
    return ok(await this.groupsService.requestToJoin(id, user.sub, body));
  }

  @Post(":id/join-requests/:requestId/review")
  async reviewJoinRequest(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Param("requestId") requestId: string,
    @Body() body: ReviewJoinRequestDto
  ) {
    return ok(await this.groupsService.reviewJoinRequest(id, requestId, user.sub, body));
  }

  @Post(":id/members/:targetUserId/community-trust-signals")
  async recordCommunityTrustSignal(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Param("targetUserId") targetUserId: string,
    @Body() body: CommunityTrustSignalDto
  ) {
    return ok(await this.groupsService.recordCommunityTrustSignal(id, targetUserId, user.sub, body));
  }

  @Post(":id/start")
  async start(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: StartGroupDto
  ) {
    return ok(await this.groupsService.start(id, user.sub, body));
  }
}
