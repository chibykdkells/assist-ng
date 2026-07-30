import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export type CatalogLineItem = {
  description: string;
  quantity?: string;
  unitCost?: string;
};

@Injectable()
export class BusinessCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async recordLineItems(ownerId: string, items: CatalogLineItem[] = []) {
    const usableItems = items
      .map((item) => ({
        name: item.description.trim(),
        normalizedName: normalizeCatalogName(item.description),
        unitPrice: Number(item.unitCost) || null
      }))
      .filter((item) => item.name.length >= 2 && item.normalizedName.length >= 2);

    await Promise.all(
      usableItems.map(async (item) => {
        const existing = await this.prisma.businessCatalogItem.findUnique({
          where: { ownerId_normalizedName: { ownerId, normalizedName: item.normalizedName } }
        });

        if (!existing) {
          await this.prisma.businessCatalogItem.create({
            data: {
              ownerId,
              name: item.name,
              normalizedName: item.normalizedName,
              unitPrice: item.unitPrice
            }
          });
          return;
        }

        await this.prisma.businessCatalogItem.update({
          where: { id: existing.id },
          data: {
            name: item.name,
            unitPrice: item.unitPrice ?? existing.unitPrice,
            timesUsed: { increment: 1 },
            lastUsedAt: new Date()
          }
        });
      })
    );
  }

  /**
   * Bulk-loads the catalog from a CSV the business exports from their own
   * records (or from Excel via "Save as CSV"). Complements recordLineItems(),
   * which grows the catalog one invoice at a time — this seeds it in one go so
   * autocomplete is useful from day one.
   *
   * The parser is deliberately forgiving: it finds the name and price columns by
   * header when present (name/item/product/description, price/amount/cost/rate),
   * and otherwise falls back to "first column is the name, a numeric column is
   * the price". Rows that don't yield a usable name are skipped, not fatal — a
   * business shouldn't lose a 200-row import because two rows are blank.
   */
  async importCsv(ownerId: string, csv: string) {
    const rows = parseCsv(csv);
    if (rows.length === 0) {
      return { imported: 0, updated: 0, skipped: 0 };
    }

    const { nameIndex, priceIndex, dataRows } = resolveColumns(rows);

    let imported = 0;
    let updated = 0;
    let skipped = 0;

    for (const row of dataRows) {
      const name = (row[nameIndex] ?? "").trim();
      const normalizedName = normalizeCatalogName(name);
      if (name.length < 2 || normalizedName.length < 2) {
        skipped += 1;
        continue;
      }
      const priceRaw = priceIndex >= 0 ? row[priceIndex] : undefined;
      const unitPrice = parsePrice(priceRaw);

      const existing = await this.prisma.businessCatalogItem.findUnique({
        where: { ownerId_normalizedName: { ownerId, normalizedName } }
      });
      if (existing) {
        await this.prisma.businessCatalogItem.update({
          where: { id: existing.id },
          // Only overwrite the price when the import actually carries one, so a
          // re-import with blank prices doesn't wipe existing ones.
          data: { name, unitPrice: unitPrice ?? existing.unitPrice }
        });
        updated += 1;
      } else {
        await this.prisma.businessCatalogItem.create({
          data: { ownerId, name, normalizedName, unitPrice }
        });
        imported += 1;
      }
    }

    return { imported, updated, skipped };
  }

  async list(ownerId: string, query?: string) {
    const q = query?.trim();
    const normalizedQuery = q ? normalizeCatalogName(q) : undefined;
    const items = await this.prisma.businessCatalogItem.findMany({
      where: {
        ownerId,
        ...(normalizedQuery
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { normalizedName: { contains: normalizedQuery } }
              ]
            }
          : {})
      },
      orderBy: [{ lastUsedAt: "desc" }, { timesUsed: "desc" }],
      take: 100
    });

    return {
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        unitPrice: item.unitPrice === null ? null : Number(item.unitPrice),
        timesUsed: item.timesUsed,
        lastUsedAt: item.lastUsedAt.toISOString(),
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString()
      }))
    };
  }
}

function normalizeCatalogName(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Minimal RFC-4180-ish CSV parser: handles quoted fields, escaped quotes ("")
 * and commas/newlines inside quotes, plus both \n and \r\n line endings. Kept
 * in-repo rather than pulling a dependency for a single import path.
 */
function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, ""); // strip BOM Excel likes to add
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      // Close the row on a line break; swallow the \n of a \r\n pair.
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  // Flush the trailing field/row if the file didn't end with a newline.
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }
  return rows;
}

const NAME_HEADERS = ["name", "item", "product", "description", "product name", "item name"];
const PRICE_HEADERS = ["price", "amount", "cost", "unit price", "unitprice", "rate", "unit cost"];

function resolveColumns(rows: string[][]): { nameIndex: number; priceIndex: number; dataRows: string[][] } {
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const headerNameIndex = header.findIndex((cell) => NAME_HEADERS.includes(cell));
  const headerPriceIndex = header.findIndex((cell) => PRICE_HEADERS.includes(cell));

  // A recognisable header row means we can trust its column names and skip it.
  if (headerNameIndex >= 0) {
    return {
      nameIndex: headerNameIndex,
      priceIndex: headerPriceIndex,
      dataRows: rows.slice(1)
    };
  }

  // No header: first column is the name; the first column that looks numeric
  // across the data is the price.
  const priceIndex = rows[0].findIndex((_, col) => col > 0 && rows.some((r) => parsePrice(r[col]) !== null));
  return { nameIndex: 0, priceIndex, dataRows: rows };
}

function parsePrice(value: string | undefined): number | null {
  if (value === undefined) return null;
  // Tolerate "₦1,200.00", "1200", " 1,200 " etc.
  const cleaned = value.replace(/[^\d.]/g, "");
  if (cleaned === "") return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : null;
}
