import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { VerificationsController } from "./verifications.controller";
import { VerificationsService } from "./verifications.service";

@Module({
  imports: [AuditModule, AuthModule, PrismaModule],
  controllers: [VerificationsController],
  providers: [VerificationsService]
})
export class VerificationsModule {}
