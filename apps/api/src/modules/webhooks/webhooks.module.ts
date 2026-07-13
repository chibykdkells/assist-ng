import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { WalletsModule } from "../wallets/wallets.module";
import { WebhooksController } from "./webhooks.controller";
import { WebhooksService } from "./webhooks.service";

@Module({
  imports: [AuditModule, WalletsModule],
  controllers: [WebhooksController],
  providers: [WebhooksService]
})
export class WebhooksModule {}
