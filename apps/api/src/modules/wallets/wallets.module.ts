import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { createWalletProviderAdapter, WALLET_PROVIDER_ADAPTER } from "./wallet-provider.adapter";
import { WalletsController } from "./wallets.controller";
import { WalletsService } from "./wallets.service";

@Module({
  imports: [AuditModule, AuthModule, PrismaModule],
  controllers: [WalletsController],
  providers: [
    WalletsService,
    {
      provide: WALLET_PROVIDER_ADAPTER,
      useFactory: createWalletProviderAdapter
    }
  ],
  exports: [WalletsService]
})
export class WalletsModule {}
