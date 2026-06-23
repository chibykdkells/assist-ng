import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CooperativesModule } from "../cooperatives/cooperatives.module";
import { P2PAgreementsModule } from "../p2p-agreements/p2p-agreements.module";
import { PrismaModule } from "../prisma/prisma.module";
import { ReportsModule } from "../reports/reports.module";
import { TradeCreditModule } from "../trade-credit/trade-credit.module";
import { AdminController } from "./admin.controller";

@Module({
  imports: [AuthModule, CooperativesModule, P2PAgreementsModule, PrismaModule, ReportsModule, TradeCreditModule],
  controllers: [AdminController]
})
export class AdminModule {}
