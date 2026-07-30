import { Body, Controller, Get, Param, Post, Query, Req } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AcceptPublicP2PAgreementDto } from "./dto/accept-public-p2p-agreement.dto";
import { P2PAgreementsService } from "./p2p-agreements.service";

@Controller("p2p-agreements/public")
export class P2PAgreementsPublicController {
  constructor(private readonly p2pAgreementsService: P2PAgreementsService) {}

  @Get(":id")
  async publicView(@Param("id") id: string) {
    return ok(await this.p2pAgreementsService.publicView(id));
  }

  @Post(":id/accept")
  async acceptPublic(
    @Param("id") id: string,
    @Body() body: AcceptPublicP2PAgreementDto,
    @Req() request: { ip?: string; headers?: Record<string, string | string[] | undefined> }
  ) {
    const userAgent = request.headers?.["user-agent"];
    return ok(
      await this.p2pAgreementsService.acceptPublic(id, body, {
        ip: request.ip ?? null,
        userAgent: Array.isArray(userAgent) ? userAgent.join(" ") : userAgent ?? null
      })
    );
  }

  // Token-gated receipt for a payee who isn't on Assist (an off-platform
  // landlord tapping the WhatsApp link). The token is the only credential — it
  // is unguessable and scoped to this one payment.
  @Get("receipts/:repaymentId")
  async publicReceipt(@Param("repaymentId") repaymentId: string, @Query("token") token: string) {
    return ok(await this.p2pAgreementsService.publicReceipt(repaymentId, token ?? ""));
  }

  @Post("receipts/:repaymentId/confirm")
  async confirmReceipt(@Param("repaymentId") repaymentId: string, @Query("token") token: string) {
    return ok(await this.p2pAgreementsService.confirmRepayment({ repaymentId, token: token ?? "" }));
  }

  @Post("receipts/:repaymentId/dispute")
  async disputeReceipt(@Param("repaymentId") repaymentId: string, @Query("token") token: string) {
    return ok(await this.p2pAgreementsService.disputeRepayment({ repaymentId, token: token ?? "" }));
  }
}
