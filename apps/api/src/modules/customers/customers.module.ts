import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { BusinessModule } from "../business/business.module";
import { PrismaModule } from "../prisma/prisma.module";
import { CustomersController } from "./customers.controller";
import { CustomersService } from "./customers.service";

@Module({
  imports: [AuthModule, BusinessModule, PrismaModule],
  controllers: [CustomersController],
  providers: [CustomersService],
  exports: [CustomersService]
})
export class CustomersModule {}
