import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AssistScoreController } from "./assist-score.controller";
import { AssistScoreService } from "./assist-score.service";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AssistScoreController],
  providers: [AssistScoreService],
  exports: [AssistScoreService]
})
export class AssistScoreModule {}
