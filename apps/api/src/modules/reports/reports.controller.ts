import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { CreateReportDto } from "./dto/create-report.dto";
import { ReportsService } from "./reports.service";

@Controller("reports")
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateReportDto
  ) {
    return ok(await this.reportsService.create(user.sub, body));
  }

  @Get("mine")
  async listMine(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.reportsService.listMine(user.sub));
  }
}
