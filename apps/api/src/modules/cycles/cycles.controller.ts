import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { PayContributionDto } from "./dto/pay-contribution.dto";
import { ProcessPayoutDto } from "./dto/process-payout.dto";
import { CyclesService } from "./cycles.service";

@Controller()
@UseGuards(AuthGuard)
export class CyclesController {
  constructor(private readonly cyclesService: CyclesService) {}

  @Get("groups/:groupId/cycles")
  async listForGroup(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("groupId") groupId: string
  ) {
    return ok(await this.cyclesService.listForGroup(groupId, user.sub));
  }

  @Get("cycles/:cycleId")
  async detail(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("cycleId") cycleId: string
  ) {
    return ok(await this.cyclesService.detail(cycleId, user.sub));
  }

  @Post("cycles/:cycleId/contributions/pay")
  async pay(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("cycleId") cycleId: string,
    @Body() body: PayContributionDto
  ) {
    return ok(await this.cyclesService.pay(cycleId, user.sub, body));
  }

  @Post("cycles/:cycleId/evaluate")
  async evaluate(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("cycleId") cycleId: string
  ) {
    return ok(await this.cyclesService.evaluate(cycleId, user.sub));
  }

  @Post("cycles/:cycleId/payouts/process")
  async processPayout(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("cycleId") cycleId: string,
    @Body() body: ProcessPayoutDto
  ) {
    return ok(await this.cyclesService.processPayout(cycleId, user.sub, body));
  }
}
