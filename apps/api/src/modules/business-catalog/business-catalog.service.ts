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
