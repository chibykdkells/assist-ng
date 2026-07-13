import { Module } from "@nestjs/common";
import { AssistScoreModule } from "../assist-score/assist-score.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletsModule } from "../wallets/wallets.module";
import { P2PAgreementsController } from "./p2p-agreements.controller";
import { P2PAgreementsPublicController } from "./p2p-agreements-public.controller";
import { P2PAgreementsService } from "./p2p-agreements.service";

@Module({
  imports: [AssistScoreModule, AuditModule, AuthModule, NotificationsModule, PrismaModule, WalletsModule],
  controllers: [P2PAgreementsPublicController, P2PAgreementsController],
  providers: [P2PAgreementsService],
  exports: [P2PAgreementsService]
})
export class P2PAgreementsModule {}
