import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessCatalogService } from "./business-catalog.service";

@Controller("business-catalog")
@UseGuards(AuthGuard)
export class BusinessCatalogController {
  constructor(private readonly businessCatalogService: BusinessCatalogService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedRequest["user"], @Query("q") q?: string) {
    return ok(await this.businessCatalogService.list(user.sub, q));
  }
}
