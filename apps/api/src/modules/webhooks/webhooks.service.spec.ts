import { createHmac } from "node:crypto";
import { UnauthorizedException } from "@nestjs/common";
import { WebhooksService } from "./webhooks.service";

const SECRET = "whsec_fintapay_123";

const auditService = { record: jest.fn().mockResolvedValue(undefined) };
const configService = {
  get: jest.fn((key: string) =>
    key === "FINTAPAY_WEBHOOK_SECRET" || key === "MONO_WEBHOOK_SECRET" ? SECRET : undefined
  )
};
const walletsService = {
  applyProviderDeposit: jest.fn().mockResolvedValue({ id: "txn-1", walletId: "wallet-1" })
};

function buildService() {
  return new WebhooksService(auditService as never, configService as never, walletsService as never);
}

function signed(body: Record<string, unknown>): { raw: Buffer; signature: string } {
  const raw = Buffer.from(JSON.stringify(body));
  return { raw, signature: createHmac("sha256", SECRET).update(raw).digest("hex") };
}

beforeEach(() => {
  jest.clearAllMocks();
  configService.get.mockImplementation((key: string) =>
    key === "FINTAPAY_WEBHOOK_SECRET" || key === "MONO_WEBHOOK_SECRET" ? SECRET : undefined
  );
});

describe("WebhooksService.handleFintapay", () => {
  it("credits the ledger on a signed successful deposit, using the event id for idempotency", async () => {
    const body = {
      id: "evt_123",
      event: "deposit.successful",
      data: { walletReference: "mock-wallet-user-1", amount: 5000, reference: "trf_1", status: "successful" }
    };
    const { raw, signature } = signed(body);
    const service = buildService();

    const result = await service.handleFintapay(raw, signature, body);

    expect(walletsService.applyProviderDeposit).toHaveBeenCalledWith({
      providerWalletReference: "mock-wallet-user-1",
      amount: 5000,
      eventId: "evt_123",
      providerReference: "trf_1"
    });
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "WALLET_DEPOSITED", metadata: expect.objectContaining({ eventId: "evt_123" }) })
    );
    expect(result).toEqual({ received: true, applied: true });
  });

  it("rejects an invalid signature (money events must be authenticated)", async () => {
    const body = { id: "evt_1", event: "deposit.successful", data: { walletReference: "w", amount: 1000 } };
    const { raw } = signed(body);
    const service = buildService();

    await expect(service.handleFintapay(raw, "deadbeef", body)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(walletsService.applyProviderDeposit).not.toHaveBeenCalled();
  });

  it("fails closed when the webhook secret is not configured", async () => {
    configService.get.mockReturnValue(undefined);
    const body = { id: "evt_1", event: "deposit.successful", data: { walletReference: "w", amount: 1000 } };
    const { raw, signature } = signed(body);
    const service = buildService();

    await expect(service.handleFintapay(raw, signature, body)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("acks-and-ignores an unknown wallet reference without crediting anyone", async () => {
    walletsService.applyProviderDeposit.mockResolvedValueOnce(null);
    const body = {
      id: "evt_9",
      event: "deposit.successful",
      data: { walletReference: "unknown-wallet", amount: 5000 }
    };
    const { raw, signature } = signed(body);
    const service = buildService();

    const result = await service.handleFintapay(raw, signature, body);

    expect(result).toEqual({ received: true, applied: false });
    expect(auditService.record).not.toHaveBeenCalled();
  });

  it("acks-and-ignores a non-deposit event", async () => {
    const body = { id: "evt_2", event: "wallet.created", data: { walletReference: "w" } };
    const { raw, signature } = signed(body);
    const service = buildService();

    const result = await service.handleFintapay(raw, signature, body);

    expect(result).toEqual({ received: true, applied: false });
    expect(walletsService.applyProviderDeposit).not.toHaveBeenCalled();
  });
});

describe("WebhooksService.handleMono", () => {
  it("verifies the signature before acknowledging", async () => {
    const body = { event: "mono.events.account_unlinked" };
    const { raw, signature } = signed(body);
    const service = buildService();

    await expect(service.handleMono(raw, signature, body)).resolves.toEqual({ received: true });
    await expect(service.handleMono(raw, "bad", body)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
