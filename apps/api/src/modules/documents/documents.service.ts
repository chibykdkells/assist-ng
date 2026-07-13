import { Injectable } from "@nestjs/common";
import type { BusinessDocumentKind, Prisma } from "@prisma/client";
import { BusinessCatalogService } from "../business-catalog/business-catalog.service";
import { CustomersService } from "../customers/customers.service";
import { PrismaService } from "../prisma/prisma.service";
import { RecordDocumentDto } from "./dto/record-document.dto";

@Injectable()
export class DocumentsService {
  constructor(
    private readonly businessCatalogService: BusinessCatalogService,
    private readonly customersService: CustomersService,
    private readonly prisma: PrismaService
  ) {}

  /**
   * One call per send: writes the paper-trail row AND grows the customer
   * book, so the mobile client doesn't have to coordinate two requests.
   * A document with an unpaid balance is an INVOICE; fully paid is a RECEIPT.
   */
  async record(ownerId: string, dto: RecordDocumentDto, branchId?: string | null) {
    const amountPaid = dto.amountPaid ?? 0;
    const balance = Math.max(0, dto.totalSold - amountPaid);
    const kind: BusinessDocumentKind = balance > 0 ? "INVOICE" : "RECEIPT";

    const document = await this.prisma.businessDocument.create({
      data: {
        ownerId,
        branchId: branchId ?? null,
        kind,
        customerName: dto.customerName.trim(),
        customerPhone: dto.customerPhone ?? null,
        customerEmail: dto.customerEmail?.toLowerCase() ?? null,
        items: (dto.items ?? []) as unknown as Prisma.InputJsonValue,
        totalSold: dto.totalSold,
        amountPaid,
        balance,
        channel: dto.channel ?? "PDF"
      }
    });

    if (dto.customerPhone) {
      await this.customersService.recordTouchpoint(
        ownerId,
        {
          name: dto.customerName,
          phone: dto.customerPhone,
          email: dto.customerEmail,
          source: dto.fromScan ? "INVOICE_SCAN" : "INVOICE"
        },
        branchId
      );
    }

    await this.businessCatalogService.recordLineItems(ownerId, dto.items ?? []);

    return { document: this.toPublic(document) };
  }

  async list(ownerId: string, filters: { kind?: string; q?: string } = {}, branchId?: string | null) {
    const kind = filters.kind === "INVOICE" || filters.kind === "RECEIPT" ? filters.kind : undefined;
    const q = filters.q?.trim();

    const documents = await this.prisma.businessDocument.findMany({
      where: {
        ownerId,
        ...(branchId ? { branchId } : {}),
        ...(kind ? { kind } : {}),
        ...(q
          ? {
              OR: [
                { customerName: { contains: q, mode: "insensitive" as const } },
                { customerPhone: { contains: q } }
              ]
            }
          : {})
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return { documents: documents.map((document) => this.toPublic(document)) };
  }

  private toPublic(document: {
    id: string;
    kind: BusinessDocumentKind;
    customerName: string;
    customerPhone: string | null;
    customerEmail: string | null;
    items: unknown;
    totalSold: unknown;
    amountPaid: unknown;
    balance: unknown;
    channel: string;
    createdAt: Date;
  }) {
    return {
      id: document.id,
      kind: document.kind,
      customerName: document.customerName,
      customerPhone: document.customerPhone,
      customerEmail: document.customerEmail,
      // Stored line items make documents reproducible — "resend" rebuilds
      // the exact invoice from this row.
      items: Array.isArray(document.items)
        ? (document.items as Array<{ description?: string; quantity?: string; unitCost?: string }>).map((item) => ({
            description: item.description ?? "",
            quantity: item.quantity,
            unitCost: item.unitCost
          }))
        : [],
      totalSold: Number(document.totalSold),
      amountPaid: Number(document.amountPaid),
      balance: Number(document.balance),
      channel: document.channel,
      createdAt: document.createdAt.toISOString()
    };
  }
}
