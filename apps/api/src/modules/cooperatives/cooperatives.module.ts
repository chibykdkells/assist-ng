import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CooperativeGovernanceService } from "./cooperative-governance.service";
import { CooperativesController } from "./cooperatives.controller";
import { CooperativesService } from "./cooperatives.service";

@Module({
  imports: [AuditModule, AuthModule, NotificationsModule, PrismaModule],
  controllers: [CooperativesController],
  providers: [CooperativesService, CooperativeGovernanceService],
  exports: [CooperativesService, CooperativeGovernanceService]
})
export class CooperativesModule {}
