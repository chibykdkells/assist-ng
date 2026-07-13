import { Module } from "@nestjs/common";
import { AssistScoreModule } from "../assist-score/assist-score.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { BusinessModule } from "../business/business.module";
import { CustomersModule } from "../customers/customers.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletsModule } from "../wallets/wallets.module";
import { TradeCreditPublicController } from "./trade-credit-public.controller";
import { TradeCreditController } from "./trade-credit.controller";
import { TradeCreditService } from "./trade-credit.service";

@Module({
  imports: [AssistScoreModule, AuditModule, AuthModule, BusinessModule, CustomersModule, NotificationsModule, PrismaModule, WalletsModule],
  controllers: [TradeCreditPublicController, TradeCreditController],
  providers: [TradeCreditService],
  exports: [TradeCreditService]
})
export class TradeCreditModule {}
