import { Injectable } from "@nestjs/common";
import type { WalletProvider } from "@prisma/client";

export const WALLET_PROVIDER_ADAPTER = Symbol("WALLET_PROVIDER_ADAPTER");

export type ProvisionWalletInput = {
  userId: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
};

export type ProvisionWalletResult = {
  provider: WalletProvider;
  providerWalletReference: string;
};

export type WalletTransferInput = {
  userId: string;
  providerWalletReference: string;
  amount: number;
  currency: string;
  idempotencyKey: string;
};

export type WalletTransferResult = {
  providerReference: string;
};

/**
 * Seam between Assist's ledger and the licensed wallet rails. The internal
 * ledger (WalletTransaction + balanceCached) stays the source of truth for
 * app behaviour; the adapter is responsible for moving real money and
 * returning the provider's reference for reconciliation.
 */
export interface WalletProviderAdapter {
  readonly provider: WalletProvider;
  provisionWallet(input: ProvisionWalletInput): Promise<ProvisionWalletResult>;
  initiateDeposit(input: WalletTransferInput): Promise<WalletTransferResult>;
  initiateWithdrawal(input: WalletTransferInput): Promise<WalletTransferResult>;
}

@Injectable()
export class MockWalletProviderAdapter implements WalletProviderAdapter {
  readonly provider = "MOCK" as const;

  async provisionWallet(input: ProvisionWalletInput): Promise<ProvisionWalletResult> {
    return {
      provider: this.provider,
      providerWalletReference: `mock-wallet-${input.userId}`
    };
  }

  async initiateDeposit(input: WalletTransferInput): Promise<WalletTransferResult> {
    this.assertNotProduction();
    return { providerReference: `mock-deposit-${input.idempotencyKey}` };
  }

  async initiateWithdrawal(input: WalletTransferInput): Promise<WalletTransferResult> {
    this.assertNotProduction();
    return { providerReference: `mock-withdrawal-${input.idempotencyKey}` };
  }

  /**
   * Mock rails mint money from nothing — harmless in dev/demo, a free-money
   * hole in production. Provisioning and non-wallet features stay available
   * (so a business-only deploy isn't blocked), but actual money movement on
   * mock rails is refused in production. Real deposits require Fintapay.
   */
  private assertNotProduction(): void {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "WALLET_PROVIDER=mock cannot move money in production. Set WALLET_PROVIDER=fintapay and configure the Fintapay rails."
      );
    }
  }
}

/**
 * Selects the wallet rails from WALLET_PROVIDER at boot. The Fintapay
 * (FINTAVA in the schema enum) integration registers its adapter here when
 * it lands; until then selecting it fails fast instead of silently running
 * on mock money.
 */
export function createWalletProviderAdapter(): WalletProviderAdapter {
  const provider = (process.env.WALLET_PROVIDER ?? "mock").toLowerCase();
  switch (provider) {
    case "mock":
      return new MockWalletProviderAdapter();
    case "fintapay":
    case "fintava":
      throw new Error(
        "Fintapay (FINTAVA) wallet adapter is not implemented yet. Implement a FintapayWalletProviderAdapter using FINTAPAY_BASE_URL/FINTAPAY_API_KEY and register it in createWalletProviderAdapter()."
      );
    default:
      throw new Error(`Unknown WALLET_PROVIDER "${provider}". Supported values: mock, fintapay.`);
  }
}
