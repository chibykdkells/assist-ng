import {
  createWalletProviderAdapter,
  MockWalletProviderAdapter
} from "./wallet-provider.adapter";

const transfer = {
  userId: "user-1",
  providerWalletReference: "mock-wallet-user-1",
  amount: 5_000,
  currency: "NGN",
  idempotencyKey: "key-1"
};

describe("MockWalletProviderAdapter production guard", () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it("moves mock money in development", async () => {
    process.env.NODE_ENV = "development";
    const adapter = new MockWalletProviderAdapter();
    await expect(adapter.initiateDeposit(transfer)).resolves.toEqual({
      providerReference: "mock-deposit-key-1"
    });
    await expect(adapter.initiateWithdrawal(transfer)).resolves.toEqual({
      providerReference: "mock-withdrawal-key-1"
    });
  });

  it("refuses to mint money in production (closes the free-money hole)", async () => {
    process.env.NODE_ENV = "production";
    const adapter = new MockWalletProviderAdapter();
    await expect(adapter.initiateDeposit(transfer)).rejects.toThrow(/cannot move money in production/);
    await expect(adapter.initiateWithdrawal(transfer)).rejects.toThrow(/cannot move money in production/);
  });

  it("still provisions wallets in production (non-money features stay available)", async () => {
    process.env.NODE_ENV = "production";
    const adapter = new MockWalletProviderAdapter();
    await expect(
      adapter.provisionWallet({
        userId: "user-1",
        email: "u@test.ng",
        phone: "+2348031234567",
        firstName: "U",
        lastName: "One"
      })
    ).resolves.toEqual({ provider: "MOCK", providerWalletReference: "mock-wallet-user-1" });
  });
});

describe("createWalletProviderAdapter", () => {
  const originalProvider = process.env.WALLET_PROVIDER;
  afterEach(() => {
    process.env.WALLET_PROVIDER = originalProvider;
  });

  it("returns the mock adapter by default", () => {
    delete process.env.WALLET_PROVIDER;
    expect(createWalletProviderAdapter()).toBeInstanceOf(MockWalletProviderAdapter);
  });

  it("fails fast when Fintapay is selected but not yet implemented", () => {
    process.env.WALLET_PROVIDER = "fintapay";
    expect(() => createWalletProviderAdapter()).toThrow(/Fintapay/);
  });

  it("rejects an unknown provider", () => {
    process.env.WALLET_PROVIDER = "monopoly-money";
    expect(() => createWalletProviderAdapter()).toThrow(/Unknown WALLET_PROVIDER/);
  });
});
