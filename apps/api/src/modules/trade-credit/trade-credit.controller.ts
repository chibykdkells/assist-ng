import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CreateTradeCreditAgreementDto } from "./dto/create-trade-credit-agreement.dto";
import { MakeTradeCreditRepaymentDto } from "./dto/make-trade-credit-repayment.dto";
import { RespondTradeCreditAgreementDto } from "./dto/respond-trade-credit-agreement.dto";
import { TradeCreditService } from "./trade-credit.service";

@Controller("trade-credit")
@UseGuards(AuthGuard)
export class TradeCreditController {
  constructor(private readonly tradeCreditService: TradeCreditService) {}

  @Get("buyer-lookup")
  async lookupBuyer(@Query("email") email: string) {
    return ok(await this.tradeCreditService.lookupBuyer(email));
  }

  @Post()
  async propose(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateTradeCreditAgreementDto
  ) {
    return ok(await this.tradeCreditService.propose(user.sub, body));
  }

  @Get("mine")
  async listMine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.tradeCreditService.listMine(user.sub));
  }

  @Get("pending-approvals")
  async pendingApprovals(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.tradeCreditService.listPendingApprovals(user.sub));
  }

  @Post(":id/approve")
  async approve(@CurrentUser() user: AuthenticatedRequest["user"], @Param("id") id: string) {
    return ok(await this.tradeCreditService.approvePendingAgreement(id, user.sub));
  }

  @Post(":id/reject-approval")
  async rejectApproval(@CurrentUser() user: AuthenticatedRequest["user"], @Param("id") id: string) {
    return ok(await this.tradeCreditService.rejectPendingAgreement(id, user.sub));
  }

  @Get(":id")
  async detail(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.tradeCreditService.detail(id, user.sub));
  }

  @Post(":id/respond")
  async respond(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: RespondTradeCreditAgreementDto
  ) {
    return ok(await this.tradeCreditService.respond(id, user.sub, body));
  }

  @Post(":id/cancel")
  async cancel(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.tradeCreditService.cancel(id, user.sub));
  }

  @Post(":id/repay")
  async repay(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: MakeTradeCreditRepaymentDto
  ) {
    return ok(await this.tradeCreditService.repay(id, user.sub, body));
  }

  @Post(":id/record-repayment")
  async recordRepayment(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: MakeTradeCreditRepaymentDto
  ) {
    return ok(await this.tradeCreditService.recordOfflineRepayment(id, user.sub, body));
  }

  @Post(":id/reminder")
  async logReminder(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.tradeCreditService.logManualReminder(id, user.sub));
  }

  @Post(":id/evaluate")
  async evaluate(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.tradeCreditService.evaluate(id, user.sub));
  }
}
