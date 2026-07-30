import { BusinessCatalogService } from "./business-catalog.service";

/**
 * Locks the CSV import parsing: header detection, headerless fallback, price
 * cleaning, quoted fields, and the "blank rows are skipped, not fatal" rule.
 * A business importing 200 products shouldn't lose the lot to two empty rows.
 */
function makeService() {
  const created: { name: string; normalizedName: string; unitPrice: number | null }[] = [];
  const updated: { name: string; unitPrice: number | null }[] = [];
  const existingByNorm = new Map<string, { id: string; unitPrice: number | null }>();

  const prisma = {
    businessCatalogItem: {
      findUnique: jest.fn(async ({ where }: { where: { ownerId_normalizedName: { normalizedName: string } } }) => {
        return existingByNorm.get(where.ownerId_normalizedName.normalizedName) ?? null;
      }),
      create: jest.fn(async ({ data }: { data: { name: string; normalizedName: string; unitPrice: number | null } }) => {
        created.push({ name: data.name, normalizedName: data.normalizedName, unitPrice: data.unitPrice });
        existingByNorm.set(data.normalizedName, { id: `id-${created.length}`, unitPrice: data.unitPrice });
      }),
      update: jest.fn(async ({ data }: { data: { name: string; unitPrice: number | null } }) => {
        updated.push({ name: data.name, unitPrice: data.unitPrice });
      })
    }
  };

  const service = new BusinessCatalogService(prisma as never);
  return { service, created, updated, existingByNorm };
}

describe("BusinessCatalogService.importCsv", () => {
  it("imports a headered CSV, detecting name and price columns by header", async () => {
    const { service, created } = makeService();
    const result = await service.importCsv(
      "owner-1",
      "Product,Price\nBag of rice,25000\nGroundnut oil (5L),18500\n"
    );

    expect(result).toEqual({ imported: 2, updated: 0, skipped: 0 });
    expect(created).toEqual([
      { name: "Bag of rice", normalizedName: "bag of rice", unitPrice: 25000 },
      { name: "Groundnut oil (5L)", normalizedName: "groundnut oil (5l)", unitPrice: 18500 }
    ]);
  });

  it("cleans currency formatting from prices", async () => {
    const { service, created } = makeService();
    await service.importCsv("owner-1", "name,unit price\nCement,\"₦4,200.00\"\n");
    expect(created[0].unitPrice).toBe(4200);
  });

  it("handles a headerless file: first column is the name, numeric column the price", async () => {
    const { service, created } = makeService();
    const result = await service.importCsv("owner-1", "Sugar 1kg,1200\nMilk tin,900\n");
    expect(result.imported).toBe(2);
    expect(created.map((c) => [c.name, c.unitPrice])).toEqual([
      ["Sugar 1kg", 1200],
      ["Milk tin", 900]
    ]);
  });

  it("keeps commas inside quoted fields together", async () => {
    const { service, created } = makeService();
    await service.importCsv("owner-1", 'name,price\n"Rice, parboiled, 50kg",32000\n');
    expect(created[0].name).toBe("Rice, parboiled, 50kg");
    expect(created[0].unitPrice).toBe(32000);
  });

  it("skips blank and nameless rows without failing the import", async () => {
    const { service, created } = makeService();
    const result = await service.importCsv("owner-1", "name,price\nBread,800\n\n,500\nEggs (crate),3000\n");
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(1); // the ",500" row has no name
    expect(created.map((c) => c.name)).toEqual(["Bread", "Eggs (crate)"]);
  });

  it("leaves a product without a price rather than inventing one", async () => {
    const { service, created } = makeService();
    await service.importCsv("owner-1", "name,price\nCustom cake,\n");
    expect(created[0].unitPrice).toBeNull();
  });

  it("updates an existing item and does not wipe its price on a blank re-import", async () => {
    const { service, updated, existingByNorm } = makeService();
    existingByNorm.set("bread", { id: "old", unitPrice: 800 });

    const result = await service.importCsv("owner-1", "name,price\nBread,\n");
    expect(result).toEqual({ imported: 0, updated: 1, skipped: 0 });
    // Blank price in the import must not overwrite the stored 800.
    expect(updated[0].unitPrice).toBe(800);
  });

  it("returns all-zero for an empty file", async () => {
    const { service } = makeService();
    expect(await service.importCsv("owner-1", "   ")).toEqual({ imported: 0, updated: 0, skipped: 0 });
  });
});
