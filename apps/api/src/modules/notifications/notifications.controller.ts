import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard, type AuthenticatedRequest } from "../auth/auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { NotificationDeliveryProcessor } from "./notification-delivery.processor";
import { NotificationTemplatePreviewDto } from "./dto/notification-template-preview.dto";
import { CreateNotificationTemplateVersionDto } from "./dto/notification-template-version.dto";
import { NotificationTemplateService } from "./notification-template.service";
import type { NotificationTemplateKey } from "./notification-template.service";
import { UpdateNotificationPreferencesDto } from "./dto/update-notification-preferences.dto";
import { NotificationsService } from "./notifications.service";

@Controller("notifications")
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(
    private readonly deliveryProcessor: NotificationDeliveryProcessor,
    private readonly templateService: NotificationTemplateService,
    private readonly notificationsService: NotificationsService
  ) {}

  @Post("deliveries/process")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async processDeliveries() {
    return ok(await this.deliveryProcessor.processQueuedDeliveries());
  }

  @Get("deliveries")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async listDeliveries(
    @Query("channel") channel?: string,
    @Query("status") status?: string,
    @Query("take") take?: string
  ) {
    return ok(await this.notificationsService.listDeliveries({ channel, status, take }));
  }

  @Post("deliveries/:id/retry")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async retryDelivery(@Param("id") id: string) {
    return ok(await this.notificationsService.retryDelivery(id));
  }

  @Get("templates/catalog")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async templateCatalog() {
    return ok(this.templateService.catalog());
  }

  @Get("templates/versions")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async listTemplateVersions(
    @Query("templateKey") templateKey?: string,
    @Query("channel") channel?: string,
    @Query("locale") locale?: string,
    @Query("status") status?: string,
    @Query("take") take?: string
  ) {
    return ok(await this.notificationsService.listTemplateVersions({ channel, locale, status, take, templateKey }));
  }

  @Post("templates/versions")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async createTemplateVersion(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: CreateNotificationTemplateVersionDto
  ) {
    return ok(
      await this.notificationsService.createTemplateVersion({
        ...body,
        actorUserId: user.sub,
        templateKey: body.templateKey as NotificationTemplateKey
      })
    );
  }

  @Post("templates/versions/:id/approve")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async approveTemplateVersion(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.notificationsService.approveTemplateVersion(id, user.sub));
  }

  @Get("templates/versions/:id/diff")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async diffTemplateVersion(
    @Param("id") id: string,
    @Query("againstId") againstId?: string
  ) {
    return ok(await this.notificationsService.diffTemplateVersion(id, againstId));
  }

  @Post("templates/versions/:id/restore-draft")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async createRollbackDraft(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.notificationsService.createRollbackDraft(id, user.sub));
  }

  @Post("templates/preview")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async previewTemplate(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: NotificationTemplatePreviewDto
  ) {
    return ok(await this.notificationsService.previewTemplate({ ...body, actorUserId: user.sub }));
  }

  @Post("templates/test-send")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async sendTemplateTest(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: NotificationTemplatePreviewDto
  ) {
    return ok(await this.notificationsService.sendTemplateTest({ ...body, actorUserId: user.sub, userId: user.sub }));
  }

  @Get("templates/test-sends")
  @UseGuards(RolesGuard)
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async listTemplateTestSends(
    @Query("templateKey") templateKey?: string,
    @Query("channel") channel?: string,
    @Query("status") status?: string,
    @Query("take") take?: string
  ) {
    return ok(await this.notificationsService.listTemplateTestSends({ channel, status, take, templateKey }));
  }

  @Get("preferences")
  async getPreferences(@CurrentUser() user: AuthenticatedRequest["user"]) {
    return ok(await this.notificationsService.getPreference(user.sub));
  }

  @Patch("preferences")
  async updatePreferences(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Body() body: UpdateNotificationPreferencesDto
  ) {
    return ok(await this.notificationsService.updatePreference(user.sub, body));
  }

  @Get()
  async listMine(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Query("type") type?: string,
    @Query("status") status?: string,
    @Query("take") take?: string
  ) {
    return ok(await this.notificationsService.listMine(user.sub, { type, status, take }));
  }

  @Post(":id/read")
  async markRead(
    @CurrentUser() user: AuthenticatedRequest["user"],
    @Param("id") id: string
  ) {
    return ok(await this.notificationsService.markRead(id, user.sub));
  }
}
