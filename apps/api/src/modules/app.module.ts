import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AdminModule } from "./admin/admin.module";
import { AssistScoreModule } from "./assist-score/assist-score.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { CooperativesModule } from "./cooperatives/cooperatives.module";
import { CyclesModule } from "./cycles/cycles.module";
import { GovernanceModule } from "./governance/governance.module";
import { GroupsModule } from "./groups/groups.module";
import { HealthModule } from "./health/health.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { P2PAgreementsModule } from "./p2p-agreements/p2p-agreements.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ReportsModule } from "./reports/reports.module";
import { TradeCreditModule } from "./trade-credit/trade-credit.module";
import { UsersModule } from "./users/users.module";
import { VerificationsModule } from "./verifications/verifications.module";
import { WalletsModule } from "./wallets/wallets.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    HealthModule,
    AdminModule,
    AssistScoreModule,
    AuditModule,
    NotificationsModule,
    UsersModule,
    AuthModule,
    CooperativesModule,
    GroupsModule,
    CyclesModule,
    GovernanceModule,
    WalletsModule,
    VerificationsModule,
    ReportsModule,
    P2PAgreementsModule,
    TradeCreditModule
  ]
})
export class AppModule {}
