import { forwardRef, Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { BusinessContextService } from "./business-context.service";
import { BusinessReportsService } from "./business-reports.service";
import { BusinessController } from "./business.controller";
import { BusinessService } from "./business.service";

@Module({
  imports: [forwardRef(() => AuditModule), forwardRef(() => AuthModule), PrismaModule],
  controllers: [BusinessController],
  providers: [BusinessService, BusinessContextService, BusinessReportsService],
  exports: [BusinessService, BusinessContextService]
})
export class BusinessModule {}
