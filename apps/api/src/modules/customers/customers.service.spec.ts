import { CustomersService } from "./customers.service";

function customerRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "customer-1",
    ownerId: "owner-1",
    name: "Emeka Traders",
    phone: "+2348031234567",
    email: "emeka@test.ng",
    address: null,
    source: "INVOICE_SCAN",
    createdAt: new Date("2026-07-01T09:00:00.000Z"),
    updatedAt: new Date("2026-07-01T09:00:00.000Z"),
    ...overrides
  };
}

function buildPrisma(existing: unknown = null) {
  return {
    businessCustomer: {
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => customerRow(data)),
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => customerRow(data)),
      findMany: jest.fn().mockResolvedValue([customerRow()])
    }
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("CustomersService.recordTouchpoint", () => {
  it("normalizes local phone formats so 0803… and +234803… are one customer", async () => {
    const prisma = buildPrisma();
    const service = new CustomersService(prisma as never);

    await service.recordTouchpoint("owner-1", {
      name: "Emeka Traders",
      phone: "0803 123 4567",
      source: "INVOICE"
    });

    expect(prisma.businessCustomer.findUnique).toHaveBeenCalledWith({
      where: { ownerId_phone: { ownerId: "owner-1", phone: "+2348031234567" } }
    });
    expect(prisma.businessCustomer.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ phone: "+2348031234567" }) })
    );
  });

  it("merges into an existing customer without erasing known details with blanks", async () => {
    const prisma = buildPrisma(customerRow({ email: "emeka@test.ng", address: "12 Market Rd" }));
    const service = new CustomersService(prisma as never);

    // A scan that only caught name+phone must not wipe the saved email/address.
    await service.recordTouchpoint("owner-1", {
      name: "Emeka Traders Ltd",
      phone: "+2348031234567",
      source: "INVOICE_SCAN"
    });

    expect(prisma.businessCustomer.create).not.toHaveBeenCalled();
    expect(prisma.businessCustomer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { name: "Emeka Traders Ltd", email: "emeka@test.ng", address: "12 Market Rd" }
      })
    );
  });

  it("silently no-ops on unusable input instead of failing the send that triggered it", async () => {
    const prisma = buildPrisma();
    const service = new CustomersService(prisma as never);

    const result = await service.recordTouchpoint("owner-1", { name: "  ", phone: "", source: "MANUAL" });

    expect(result).toBeNull();
    expect(prisma.businessCustomer.create).not.toHaveBeenCalled();
  });
});
