import { Module } from "@nestjs/common";
import { AssistScoreModule } from "../assist-score/assist-score.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrismaModule } from "../prisma/prisma.module";
import { GroupsController } from "./groups.controller";
import { GroupsService } from "./groups.service";

@Module({
  imports: [AssistScoreModule, AuditModule, AuthModule, NotificationsModule, PrismaModule],
  controllers: [GroupsController],
  providers: [GroupsService]
})
export class GroupsModule {}
