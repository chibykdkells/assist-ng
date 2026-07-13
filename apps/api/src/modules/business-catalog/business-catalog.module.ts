import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { BusinessCatalogController } from "./business-catalog.controller";
import { BusinessCatalogService } from "./business-catalog.service";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [BusinessCatalogController],
  providers: [BusinessCatalogService],
  exports: [BusinessCatalogService]
})
export class BusinessCatalogModule {}
