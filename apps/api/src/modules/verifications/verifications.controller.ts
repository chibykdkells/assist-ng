import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { IdentityVerificationDto } from "./dto/identity-verification.dto";
import { VerificationsService } from "./verifications.service";

@Controller("verifications")
@UseGuards(AuthGuard)
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @Get("me")
  async me(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.verificationsService.getMine(user.sub));
  }

  @Post("identity")
  async verifyIdentity(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: IdentityVerificationDto
  ) {
    return ok(await this.verificationsService.verifyIdentity(user.sub, body));
  }
}

