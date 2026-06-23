import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CreateP2PAgreementDto } from "./dto/create-p2p-agreement.dto";
import { MakeP2PRepaymentDto } from "./dto/make-p2p-repayment.dto";
import { RespondP2PAgreementDto } from "./dto/respond-p2p-agreement.dto";
import { P2PAgreementsService } from "./p2p-agreements.service";

@Controller("p2p-agreements")
@UseGuards(AuthGuard)
export class P2PAgreementsController {
  constructor(private readonly p2pAgreementsService: P2PAgreementsService) {}

  @Post()
  async propose(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateP2PAgreementDto
  ) {
    return ok(await this.p2pAgreementsService.propose(user.sub, body));
  }

  @Get("mine")
  async listMine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.p2pAgreementsService.listMine(user.sub));
  }

  @Get(":id")
  async detail(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.p2pAgreementsService.detail(id, user.sub));
  }

  @Post(":id/respond")
  async respond(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: RespondP2PAgreementDto
  ) {
    return ok(await this.p2pAgreementsService.respond(id, user.sub, body));
  }

  @Post(":id/cancel")
  async cancel(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.p2pAgreementsService.cancel(id, user.sub));
  }

  @Post(":id/repay")
  async repay(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: MakeP2PRepaymentDto
  ) {
    return ok(await this.p2pAgreementsService.repay(id, user.sub, body));
  }

  @Post(":id/evaluate")
  async evaluate(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.p2pAgreementsService.evaluate(id, user.sub));
  }
}
