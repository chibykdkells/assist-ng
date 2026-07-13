import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AcceptPublicTradeCreditAgreementDto } from "./dto/accept-public-trade-credit-agreement.dto";
import { TradeCreditService } from "./trade-credit.service";

/**
 * Unauthenticated share-link routes. Invited debtors open these from the
 * WhatsApp message before they have an account, so no AuthGuard here — the
 * unguessable agreement id is the access token (docs/55).
 */
@Controller("trade-credit/public")
export class TradeCreditPublicController {
  constructor(private readonly tradeCreditService: TradeCreditService) {}

  @Get(":id")
  async publicView(@Param("id") id: string) {
    return ok(await this.tradeCreditService.publicView(id));
  }

  @Post(":id/accept")
  async acceptPublic(
    @Param("id") id: string,
    @Body() body: AcceptPublicTradeCreditAgreementDto,
    @Req() request: { ip?: string; headers?: Record<string, string | string[] | undefined> }
  ) {
    const userAgent = request.headers?.["user-agent"];
    return ok(
      await this.tradeCreditService.acceptPublic(id, body, {
        ip: request.ip ?? null,
        userAgent: Array.isArray(userAgent) ? userAgent.join(" ") : userAgent ?? null
      })
    );
  }
}
