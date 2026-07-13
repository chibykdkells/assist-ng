import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AdminModule } from "./admin/admin.module";
import { AssistScoreModule } from "./assist-score/assist-score.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { BusinessCatalogModule } from "./business-catalog/business-catalog.module";
import { BusinessModule } from "./business/business.module";
import { BusinessProfileModule } from "./business-profile/business-profile.module";
import { CooperativesModule } from "./cooperatives/cooperatives.module";
import { CustomersModule } from "./customers/customers.module";
import { DocumentsModule } from "./documents/documents.module";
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
import { WebhooksModule } from "./webhooks/webhooks.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    PrismaModule,
    HealthModule,
    AdminModule,
    AssistScoreModule,
    AuditModule,
    NotificationsModule,
    UsersModule,
    AuthModule,
    BusinessCatalogModule,
    BusinessModule,
    BusinessProfileModule,
    CooperativesModule,
    CustomersModule,
    DocumentsModule,
    GroupsModule,
    CyclesModule,
    GovernanceModule,
    WalletsModule,
    VerificationsModule,
    ReportsModule,
    P2PAgreementsModule,
    TradeCreditModule,
    WebhooksModule
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard
    }
  ]
})
export class AppModule {}
