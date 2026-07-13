import { Body, Controller, Get, Param, Post, Req } from "@nestjs/common";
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
}
