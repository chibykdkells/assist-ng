import {
  createIdentityProviderAdapter,
  MockIdentityProviderAdapter,
  MonoIdentityProviderAdapter
} from "./identity-provider.adapter";

const input = { nin: "12345678901", bvn: "10987654321" };

describe("MockIdentityProviderAdapter", () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it("verifies well-formed numbers in development and never returns the raw NIN/BVN", async () => {
    process.env.NODE_ENV = "development";
    const result = await new MockIdentityProviderAdapter().verifyIdentity(input);
    expect(result.verified).toBe(true);
    expect(result.reference).toMatch(/^mock-identity-/);
    expect(result.reference).not.toContain(input.nin);
    expect(result.reference).not.toContain(input.bvn);
  });

  it("refuses to approve identities in production (closes the fake-KYC hole)", async () => {
    process.env.NODE_ENV = "production";
    await expect(new MockIdentityProviderAdapter().verifyIdentity(input)).rejects.toThrow(
      /cannot verify identities in production/
    );
  });
});

describe("MonoIdentityProviderAdapter", () => {
  const originalKey = process.env.MONO_SECRET_KEY;
  const originalBase = process.env.MONO_BASE_URL;
  afterEach(() => {
    process.env.MONO_SECRET_KEY = originalKey;
    process.env.MONO_BASE_URL = originalBase;
  });

  it("fails fast without a secret key instead of passing everyone", async () => {
    delete process.env.MONO_SECRET_KEY;
    await expect(new MonoIdentityProviderAdapter().verifyIdentity(input)).rejects.toThrow(/MONO_SECRET_KEY/);
  });

  it("calls the Mono NIN lookup with the sec-key header and maps a matched identity to verified", async () => {
    process.env.MONO_SECRET_KEY = "test_sk_123";
    process.env.MONO_BASE_URL = "https://api.withmono.com";
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "lookup_ref_1", data: { first_name: "Ada", last_name: "Obi" } })
    });
    (global as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;

    const result = await new MonoIdentityProviderAdapter().verifyIdentity(input);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.withmono.com/v3/lookup/nin",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "mono-sec-key": "test_sk_123" })
      })
    );
    expect(result).toEqual({
      verified: true,
      provider: "mono",
      reference: "lookup_ref_1",
      matchedName: "Ada Obi"
    });
    // The request body carries the NIN to Mono but the result never echoes it back.
    expect(JSON.stringify(result)).not.toContain(input.nin);
  });

  it("surfaces a friendly error when Mono rejects the lookup", async () => {
    process.env.MONO_SECRET_KEY = "test_sk_123";
    const fetchMock = jest.fn().mockResolvedValue({ ok: false, status: 422, text: async () => "invalid nin" });
    (global as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;

    await expect(new MonoIdentityProviderAdapter().verifyIdentity(input)).rejects.toThrow(/Could not verify/);
  });
});

describe("createIdentityProviderAdapter", () => {
  const original = process.env.IDENTITY_PROVIDER;
  afterEach(() => {
    process.env.IDENTITY_PROVIDER = original;
  });

  it("defaults to the mock adapter", () => {
    delete process.env.IDENTITY_PROVIDER;
    expect(createIdentityProviderAdapter()).toBeInstanceOf(MockIdentityProviderAdapter);
  });

  it("returns the Mono adapter when selected", () => {
    process.env.IDENTITY_PROVIDER = "mono";
    expect(createIdentityProviderAdapter()).toBeInstanceOf(MonoIdentityProviderAdapter);
  });

  it("rejects an unknown provider", () => {
    process.env.IDENTITY_PROVIDER = "guesswork";
    expect(() => createIdentityProviderAdapter()).toThrow(/Unknown IDENTITY_PROVIDER/);
  });
});
