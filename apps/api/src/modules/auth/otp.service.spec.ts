import { createHash } from "node:crypto";
import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { OtpService } from "./otp.service";

const configService = {
  get: jest.fn().mockReturnValue("mock")
};

function hash(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function tokenRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "token-1",
    identifier: "user@test.ng",
    purpose: "EMAIL_VERIFY",
    codeHash: hash("123456"),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    consumedAt: null,
    attempts: 0,
    createdAt: new Date(),
    ...overrides
  };
}

function buildPrisma(overrides: Record<string, unknown> = {}) {
  return {
    verificationToken: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => tokenRow(data)),
      findFirst: jest.fn().mockResolvedValue(tokenRow()),
      update: jest.fn().mockResolvedValue(tokenRow()),
      ...overrides
    }
  };
}

function buildService(prisma: ReturnType<typeof buildPrisma>) {
  return new OtpService(configService as never, prisma as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  configService.get.mockReturnValue("mock");
});

describe("OtpService.issue", () => {
  it("stores only a hash, invalidates prior codes, and returns the dev code under mock delivery", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    const result = await service.issue("user@test.ng", "EMAIL_VERIFY");

    expect(result.devCode).toMatch(/^\d{6}$/);
    expect(prisma.verificationToken.deleteMany).toHaveBeenCalledWith({
      where: { identifier: "user@test.ng", purpose: "EMAIL_VERIFY", consumedAt: null }
    });
    const created = prisma.verificationToken.create.mock.calls[0][0].data as Record<string, string>;
    // The raw code must never be stored.
    expect(created.codeHash).not.toContain(result.devCode);
    expect(created.codeHash).toBe(hash(result.devCode!));
  });

  it("fails fast when a real provider is selected without its credentials, rather than dropping codes silently", async () => {
    // termii selected for SMS, but no TERMII_API_KEY configured.
    configService.get.mockImplementation((key: string) => (key === "SMS_PROVIDER" ? "termii" : undefined));
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(service.issue("+2348031234567", "PHONE_VERIFY")).rejects.toThrow(/TERMII_API_KEY/);
    // The code row is still written (hash stored) even though delivery failed —
    // a resend can re-deliver without minting a new secret prematurely.
    expect(prisma.verificationToken.create).toHaveBeenCalled();
  });

  it("refuses an unknown provider instead of pretending to send", async () => {
    configService.get.mockImplementation((key: string) => (key === "SMS_PROVIDER" ? "carrier-pigeon" : undefined));
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(service.issue("+2348031234567", "PHONE_VERIFY")).rejects.toThrow(/no delivery implementation/);
  });

  it("delivers a phone code through Termii with the number in bare international form", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, text: async () => "" });
    (global as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
    configService.get.mockImplementation((key: string) => {
      const values: Record<string, string> = {
        SMS_PROVIDER: "termii",
        TERMII_API_KEY: "tk_live_123",
        TERMII_SENDER_ID: "Assist",
        TERMII_BASE_URL: "https://api.ng.termii.com"
      };
      return values[key];
    });
    const prisma = buildPrisma();
    const service = buildService(prisma);

    const result = await service.issue("+2348031234567", "PHONE_VERIFY");

    // No dev code leaks once a real provider is handling delivery.
    expect(result.devCode).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.ng.termii.com/api/sms/send",
      expect.objectContaining({ method: "POST" })
    );
    const body = JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body);
    expect(body.to).toBe("2348031234567");
    expect(body.api_key).toBe("tk_live_123");
    expect(body.sms).toMatch(/\d{6}/);
  });

  it("surfaces a friendly error (and logs the detail) when Termii rejects the send", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 401, text: async () => "invalid api key" });
    (global as unknown as { fetch: typeof fetch }).fetch = fetchMock as unknown as typeof fetch;
    configService.get.mockImplementation((key: string) =>
      key === "SMS_PROVIDER" ? "termii" : key === "TERMII_API_KEY" ? "bad-key" : undefined
    );
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(service.issue("+2348031234567", "PHONE_VERIFY")).rejects.toThrow(/Could not send/);
  });
});

describe("OtpService.verify", () => {
  it("consumes a correct code", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await service.verify("user@test.ng", "EMAIL_VERIFY", "123456");

    expect(prisma.verificationToken.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { consumedAt: expect.any(Date) } })
    );
  });

  it("rejects a wrong code and burns an attempt", async () => {
    const prisma = buildPrisma();
    const service = buildService(prisma);

    await expect(service.verify("user@test.ng", "EMAIL_VERIFY", "000000")).rejects.toBeInstanceOf(
      UnauthorizedException
    );
    expect(prisma.verificationToken.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { attempts: { increment: 1 } } })
    );
  });

  it("rejects when no active code exists", async () => {
    const prisma = buildPrisma({ findFirst: jest.fn().mockResolvedValue(null) });
    const service = buildService(prisma);

    await expect(service.verify("user@test.ng", "EMAIL_VERIFY", "123456")).rejects.toBeInstanceOf(
      BadRequestException
    );
  });

  it("rejects expired codes", async () => {
    const prisma = buildPrisma({
      findFirst: jest.fn().mockResolvedValue(tokenRow({ expiresAt: new Date(Date.now() - 1_000) }))
    });
    const service = buildService(prisma);

    await expect(service.verify("user@test.ng", "EMAIL_VERIFY", "123456")).rejects.toThrow(/expired/);
  });

  it("locks after five wrong attempts — even with the right code", async () => {
    const prisma = buildPrisma({
      findFirst: jest.fn().mockResolvedValue(tokenRow({ attempts: 5 }))
    });
    const service = buildService(prisma);

    await expect(service.verify("user@test.ng", "EMAIL_VERIFY", "123456")).rejects.toThrow(
      /Too many wrong attempts/
    );
  });
});
