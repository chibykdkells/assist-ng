import { Controller, Get, Param, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AssistScoreService } from "./assist-score.service";

@Controller()
@UseGuards(AuthGuard, RolesGuard)
export class AssistScoreController {
  constructor(private readonly assistScoreService: AssistScoreService) {}

  @Get("users/me/assist-score")
  async mine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.assistScoreService.getForUser(user.sub));
  }

  @Get("admin/users/:id/assist-score")
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async adminView(@Param("id") id: string) {
    return ok(await this.assistScoreService.getForUser(id));
  }
}
