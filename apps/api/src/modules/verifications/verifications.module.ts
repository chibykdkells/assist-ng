import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import {
  createIdentityProviderAdapter,
  IDENTITY_PROVIDER_ADAPTER
} from "./identity-provider.adapter";
import { VerificationsController } from "./verifications.controller";
import { VerificationsService } from "./verifications.service";

@Module({
  imports: [AuditModule, AuthModule, PrismaModule],
  controllers: [VerificationsController],
  providers: [
    VerificationsService,
    {
      provide: IDENTITY_PROVIDER_ADAPTER,
      useFactory: createIdentityProviderAdapter
    }
  ]
})
export class VerificationsModule {}
