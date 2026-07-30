import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessCatalogService } from "./business-catalog.service";
import { ImportCatalogDto } from "./dto/import-catalog.dto";

@Controller("business-catalog")
@UseGuards(AuthGuard)
export class BusinessCatalogController {
  constructor(private readonly businessCatalogService: BusinessCatalogService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedRequest["user"], @Query("q") q?: string) {
    return ok(await this.businessCatalogService.list(user.sub, q));
  }

  @Post("import")
  async importCsv(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: ImportCatalogDto) {
    return ok(await this.businessCatalogService.importCsv(user.sub, body.csv));
  }
}
