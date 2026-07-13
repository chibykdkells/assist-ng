import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessProfileService } from "./business-profile.service";
import { UpdateBusinessProfileDto } from "./dto/update-business-profile.dto";

@Controller("business-profile")
@UseGuards(AuthGuard)
export class BusinessProfileController {
  constructor(private readonly businessProfileService: BusinessProfileService) {}

  @Get("me")
  async getMine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.businessProfileService.getMine(user.sub));
  }

  @Put("me")
  async update(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: UpdateBusinessProfileDto) {
    return ok(await this.businessProfileService.update(user.sub, body));
  }
}
