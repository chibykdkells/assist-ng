import { Module } from "@nestjs/common";
import { AssistScoreModule } from "../assist-score/assist-score.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletsModule } from "../wallets/wallets.module";
import { TradeCreditController } from "./trade-credit.controller";
import { TradeCreditService } from "./trade-credit.service";

@Module({
  imports: [AssistScoreModule, AuditModule, AuthModule, NotificationsModule, PrismaModule, WalletsModule],
  controllers: [TradeCreditController],
  providers: [TradeCreditService],
  exports: [TradeCreditService]
})
export class TradeCreditModule {}
