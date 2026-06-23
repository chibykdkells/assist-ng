import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ok } from "../../common/api-response";
import { AuthGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuditService } from "./audit.service";

@Controller("admin/audit-logs")
@UseGuards(AuthGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles("PLATFORM_ADMIN", "COOPERATIVE_ADMIN")
  async listRecent(
    @Query("action") action?: string,
    @Query("targetType") targetType?: string,
    @Query("actorUserId") actorUserId?: string,
    @Query("take") take?: string
  ) {
    return ok(await this.auditService.listRecent({ action, targetType, actorUserId, take }));
  }
}
