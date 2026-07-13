import { Injectable } from "@nestjs/common";
import type { CustomerSource } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

export type CustomerTouchpoint = {
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  source: CustomerSource;
};

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every business touchpoint (invoice sent, receipt scanned, trade credit
   * issued, manual entry) funnels through here. Upserts by owner+phone so a
   * customer met twice is one record, and never erases known details with
   * blanks — a scan that only caught the phone won't wipe the saved email.
   */
  async recordTouchpoint(ownerId: string, touchpoint: CustomerTouchpoint, branchId?: string | null) {
    const phone = normalizePhone(touchpoint.phone);
    const name = touchpoint.name.trim();
    if (!phone || !name) {
      return null;
    }
    const email = touchpoint.email?.trim().toLowerCase() || null;
    const address = touchpoint.address?.trim() || null;

    // The customer book is business-wide (owner + phone) — a customer met at
    // any branch is one record, so their credit reputation follows them across
    // branches. branchId just records where they were first met.
    const existing = await this.prisma.businessCustomer.findUnique({
      where: { ownerId_phone: { ownerId, phone } }
    });

    if (!existing) {
      return this.prisma.businessCustomer.create({
        data: { ownerId, branchId: branchId ?? null, name, phone, email, address, source: touchpoint.source }
      });
    }

    return this.prisma.businessCustomer.update({
      where: { id: existing.id },
      data: {
        name,
        email: email ?? existing.email,
        address: address ?? existing.address
      }
    });
  }

  async list(ownerId: string, query?: string, branchId?: string | null) {
    const q = query?.trim();
    const customers = await this.prisma.businessCustomer.findMany({
      where: {
        ownerId,
        // Staff see their branch's customer list; owner (branchId undefined)
        // sees every branch.
        ...(branchId ? { branchId } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { phone: { contains: q } },
                { email: { contains: q, mode: "insensitive" as const } }
              ]
            }
          : {})
      },
      orderBy: { updatedAt: "desc" },
      take: 100
    });

    return {
      customers: customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        source: customer.source,
        createdAt: customer.createdAt.toISOString(),
        updatedAt: customer.updatedAt.toISOString()
      }))
    };
  }
}

/** Normalises Nigerian numbers to +234… so 0803… and +234803… dedupe. */
function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  if (digits.startsWith("0") && digits.length === 11) {
    return `+234${digits.slice(1)}`;
  }
  if (digits.startsWith("234")) {
    return `+${digits}`;
  }
  return digits;
}
