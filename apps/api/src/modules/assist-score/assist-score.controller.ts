import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AssistScoreService } from "./assist-score.service";

@Controller()
export class AssistScoreController {
  constructor(private readonly assistScoreService: AssistScoreService) {}

  @Get("users/me/assist-score")
  @UseGuards(AuthGuard, RolesGuard)
  async mine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.assistScoreService.getForUser(user.sub));
  }

  // Global Trust Search — any signed-in member can look up others before
  // entering a financial relationship. Placed before the :handle route.
  @Get("trust/search")
  @UseGuards(AuthGuard, RolesGuard)
  async search(@CurrentUser() user: AuthenticatedRequest["user"], @Query("q") q?: string) {
    return ok(await this.assistScoreService.search(q ?? "", user.sub));
  }

  // Public, privacy-safe Trust Profile by Assist ID (or user id).
  @Get("trust/profile/:handle")
  async publicProfile(@Param("handle") handle: string) {
    return ok(await this.assistScoreService.getPublicProfile(handle));
  }

  @Get("admin/users/:id/assist-score")
  @UseGuards(AuthGuard, RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async adminView(@Param("id") id: string) {
    return ok(await this.assistScoreService.getForUser(id));
  }
}
