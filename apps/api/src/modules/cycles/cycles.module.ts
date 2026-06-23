import { Module } from "@nestjs/common";
import { AssistScoreModule } from "../assist-score/assist-score.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletsModule } from "../wallets/wallets.module";
import { CyclesController } from "./cycles.controller";
import { CyclesService } from "./cycles.service";

@Module({
  imports: [AssistScoreModule, AuditModule, AuthModule, NotificationsModule, PrismaModule, WalletsModule],
  controllers: [CyclesController],
  providers: [CyclesService]
})
export class CyclesModule {}
