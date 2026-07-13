import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuditService } from "../audit/audit.service";
import { WalletsService } from "../wallets/wallets.service";
import { verifyHmacSignature } from "./webhook-signature";

type FintapayEvent = {
  id?: string;
  event?: string;
  type?: string;
  data?: {
    reference?: string;
    walletReference?: string;
    account_reference?: string;
    amount?: number | string;
    status?: string;
  };
};

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    private readonly walletsService: WalletsService
  ) {}

  /**
   * Fintapay deposit notifications. The customer paid into their virtual
   * account off-platform; this credits the internal ledger. Signature is
   * verified against the raw bytes, and crediting is idempotent (the event id
   * is the ledger idempotency key), so provider redeliveries are safe.
   */
  async handleFintapay(rawBody: Buffer, signature: string | undefined, body: FintapayEvent) {
    const secret = this.configService.get<string>("FINTAPAY_WEBHOOK_SECRET");
    if (!secret) {
      // Fail closed: an unconfigured secret must not accept unsigned money events.
      throw new UnauthorizedException("Webhook secret is not configured.");
    }
    if (!verifyHmacSignature(rawBody, signature, secret)) {
      throw new UnauthorizedException("Invalid webhook signature.");
    }

    const eventType = body.event ?? body.type ?? "unknown";
    const eventId = body.id;
    const data = body.data ?? {};
    const walletReference = data.walletReference ?? data.account_reference ?? data.reference;
    const amount = typeof data.amount === "string" ? Number(data.amount) : data.amount;
    const isSuccessfulDeposit =
      /deposit|transfer|collection|credit/i.test(eventType) && (data.status ?? "successful") !== "failed";

    if (!eventId || !walletReference || !amount || amount <= 0 || !isSuccessfulDeposit) {
      // Ack anything we don't act on so the provider stops retrying, but log it.
      this.logger.log(`Fintapay webhook ignored (type=${eventType}, id=${eventId ?? "none"}).`);
      return { received: true, applied: false };
    }

    const transaction = await this.walletsService.applyProviderDeposit({
      providerWalletReference: walletReference,
      amount,
      eventId,
      providerReference: data.reference
    });

    if (!transaction) {
      this.logger.warn(`Fintapay deposit for unknown wallet reference "${walletReference}" (event ${eventId}).`);
      return { received: true, applied: false };
    }

    await this.auditService.record({
      action: "WALLET_DEPOSITED",
      targetType: "Wallet",
      targetId: transaction.walletId,
      metadata: { amount, provider: "FINTAPAY", eventId, source: "webhook" }
    });

    return { received: true, applied: true };
  }

  /**
   * Mono account events (unlink / reauthorisation). Verifies the signature;
   * the concrete account-state handling lands with the Mono bank-linking
   * slice. Verified-and-ignored beats accepting unsigned events.
   */
  async handleMono(rawBody: Buffer, signature: string | undefined, body: { event?: string }) {
    const secret = this.configService.get<string>("MONO_WEBHOOK_SECRET");
    if (!secret) {
      throw new UnauthorizedException("Webhook secret is not configured.");
    }
    if (!verifyHmacSignature(rawBody, signature, secret)) {
      throw new UnauthorizedException("Invalid webhook signature.");
    }
    this.logger.log(`Mono webhook received (event=${body.event ?? "unknown"}).`);
    return { received: true };
  }
}
