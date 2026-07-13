import { Body, Controller, Get, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { BusinessContextService } from "./business-context.service";
import { BusinessReportsService } from "./business-reports.service";
import { BusinessService } from "./business.service";
import { CreateBranchDto } from "./dto/create-branch.dto";
import { CreateStaffDto } from "./dto/create-staff.dto";

@Controller("business")
@UseGuards(AuthGuard)
export class BusinessController {
  constructor(
    private readonly businessService: BusinessService,
    private readonly businessContext: BusinessContextService,
    private readonly businessReports: BusinessReportsService
  ) {}

  @Get("context")
  async context(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok({ context: await this.businessContext.resolve(user.sub) });
  }

  @Get("reports")
  async reports(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.businessReports.report(user.sub));
  }

  @Get("activity")
  async activity(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.businessReports.activity(user.sub));
  }

  @Get("branches")
  async listBranches(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.businessService.listBranches(user.sub));
  }

  @Post("branches")
  async createBranch(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: CreateBranchDto) {
    return ok(await this.businessService.createBranch(user.sub, body));
  }

  @Put("branches/:id")
  async updateBranch(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: CreateBranchDto
  ) {
    return ok(await this.businessService.updateBranch(user.sub, id, body));
  }

  @Get("staff")
  async listStaff(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.businessService.listStaff(user.sub));
  }

  @Post("staff")
  async createStaff(@CurrentUser() user: AuthenticatedRequest["user"], @Body() body: CreateStaffDto) {
    return ok(await this.businessService.createStaff(user.sub, body));
  }

  @Patch("staff/:id/active")
  async setStaffActive(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: { isActive: boolean }
  ) {
    return ok(await this.businessService.setStaffActive(user.sub, id, body.isActive !== false));
  }
}
