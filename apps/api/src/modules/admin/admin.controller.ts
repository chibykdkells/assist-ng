import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CooperativesService } from "../cooperatives/cooperatives.service";
import { RejectCooperativeDto } from "../cooperatives/dto/reject-cooperative.dto";
import { P2PAgreementsService } from "../p2p-agreements/p2p-agreements.service";
import { PrismaService } from "../prisma/prisma.service";
import { ResolveReportDto } from "../reports/dto/resolve-report.dto";
import { ReportsService } from "../reports/reports.service";
import { TradeCreditService } from "../trade-credit/trade-credit.service";

@Controller("admin")
@UseGuards(AuthGuard, RolesGuard)
export class AdminController {
  constructor(
    private readonly cooperativesService: CooperativesService,
    private readonly p2pAgreementsService: P2PAgreementsService,
    private readonly prisma: PrismaService,
    private readonly reportsService: ReportsService,
    private readonly tradeCreditService: TradeCreditService
  ) {}

  @Get("overview")
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async overview() {
    const [registeredUsers, pendingVerifications, activeGroups] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({
        where: {
          verificationLevel: "LEVEL_0"
        }
      }),
      this.prisma.group.count({
        where: {
          status: "ACTIVE"
        }
      })
    ]);

    return ok({
      message: "Assist NG admin overview is ready.",
      metrics: {
        registeredUsers,
        pendingVerifications,
        activeGroups
      }
    });
  }

  @Get("cooperatives/pending-verification")
  @Roles("PLATFORM_ADMIN")
  async listCooperativesPendingVerification() {
    return ok(await this.cooperativesService.listPendingVerification());
  }

  @Get("cooperatives")
  @Roles("PLATFORM_ADMIN")
  async listAllCooperatives() {
    return ok(await this.cooperativesService.listAllForOversight());
  }

  @Post("cooperatives/:id/verify")
  @Roles("PLATFORM_ADMIN")
  async verifyCooperative(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.cooperativesService.verify(id, user.sub));
  }

  @Post("cooperatives/:id/reject")
  @Roles("PLATFORM_ADMIN")
  async rejectCooperative(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: RejectCooperativeDto
  ) {
    return ok(await this.cooperativesService.reject(id, user.sub, body));
  }

  @Get("reports")
  @Roles("PLATFORM_ADMIN")
  async listReports(@Query("status") status?: string, @Query("category") category?: string) {
    return ok(await this.reportsService.list({ status, category }));
  }

  @Post("reports/:id/assign")
  @Roles("PLATFORM_ADMIN")
  async assignReport(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.reportsService.assign(id, user.sub));
  }

  @Post("reports/:id/resolve")
  @Roles("PLATFORM_ADMIN")
  async resolveReport(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string,
    @Body() body: ResolveReportDto
  ) {
    return ok(await this.reportsService.resolve(id, user.sub, body));
  }

  @Get("p2p-agreements")
  @Roles("PLATFORM_ADMIN")
  async listAllP2PAgreements(@Query("status") status?: string) {
    return ok(await this.p2pAgreementsService.listAllForOversight({ status }));
  }

  @Post("p2p-agreements/send-due-reminders")
  @Roles("PLATFORM_ADMIN")
  async sendP2PDueReminders() {
    return ok(await this.p2pAgreementsService.sendDueReminders());
  }

  @Get("trade-credit")
  @Roles("PLATFORM_ADMIN")
  async listAllTradeCreditAgreements(@Query("status") status?: string) {
    return ok(await this.tradeCreditService.listAllForOversight({ status }));
  }

  @Post("trade-credit/send-due-reminders")
  @Roles("PLATFORM_ADMIN")
  async sendTradeCreditDueReminders() {
    return ok(await this.tradeCreditService.sendDueReminders());
  }
}
