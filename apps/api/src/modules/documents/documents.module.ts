import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BusinessCatalogModule } from "../business-catalog/business-catalog.module";
import { BusinessModule } from "../business/business.module";
import { CustomersModule } from "../customers/customers.module";
import { PrismaModule } from "../prisma/prisma.module";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";

@Module({
  imports: [AuthModule, BusinessCatalogModule, BusinessModule, CustomersModule, PrismaModule],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService]
})
export class DocumentsModule {}
