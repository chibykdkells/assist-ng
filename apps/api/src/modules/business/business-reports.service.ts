import { ForbiddenException, Injectable } from "@nestjs/common";
import type { TradeCreditAgreementStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { BusinessContextService } from "./business-context.service";

type BranchReport = {
  branchId: string;
  branchName: string;
  isPrimary: boolean;
  customers: number;
  staff: number;
  salesTotal: number; // lifetime value of invoices + receipts issued
  invoicesOutstanding: number; // unpaid balance still owed on documents
  creditIssuedCount: number;
  creditIssuedAmount: number;
  creditOutstanding: number; // accepted trade credit not yet repaid
  creditOverdue: number; // of the outstanding, the part already past due
};

const OPEN_CREDIT: TradeCreditAgreementStatus[] = ["ACTIVE", "DEFAULTED"];
const ISSUED_CREDIT: TradeCreditAgreementStatus[] = ["PROPOSED", "ACTIVE", "COMPLETED", "DEFAULTED"];

@Injectable()
export class BusinessReportsService {
  constructor(
    private readonly businessContext: BusinessContextService,
    private readonly prisma: PrismaService
  ) {}

  /**
   * Branch performance. The owner gets every branch plus a cumulative total;
   * a staff member gets only their own branch.
   */
  async report(userId: string) {
    const context = await this.businessContext.resolve(userId);
    if (!context) {
      throw new ForbiddenException("This account is not part of a business.");
    }
    const ownerId = context.ownerId;

    const branches = await this.prisma.businessBranch.findMany({
      where: { ownerId, ...(context.isOwner ? {} : { id: context.branchId ?? "__none__" }) },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
    });

    const [docs, customers, staff, openCredit, overdueCredit, issuedCredit] = await Promise.all([
      this.prisma.businessDocument.groupBy({
        by: ["branchId"],
        where: { ownerId },
        _sum: { totalSold: true, balance: true }
      }),
      this.prisma.businessCustomer.groupBy({ by: ["branchId"], where: { ownerId }, _count: { _all: true } }),
      this.prisma.businessStaff.groupBy({
        by: ["branchId"],
        where: { ownerId, isActive: true },
        _count: { _all: true }
      }),
      this.prisma.tradeCreditAgreement.groupBy({
        by: ["branchId"],
        where: { supplierId: ownerId, status: { in: OPEN_CREDIT } },
        _sum: { creditAmount: true, repaidTotal: true }
      }),
      this.prisma.tradeCreditAgreement.groupBy({
        by: ["branchId"],
        where: { supplierId: ownerId, status: { in: OPEN_CREDIT }, dueAt: { lt: new Date() } },
        _sum: { creditAmount: true, repaidTotal: true }
      }),
      this.prisma.tradeCreditAgreement.groupBy({
        by: ["branchId"],
        where: { supplierId: ownerId, status: { in: ISSUED_CREDIT } },
        _sum: { creditAmount: true },
        _count: { _all: true }
      })
    ]);

    const num = (value: unknown) => (value == null ? 0 : Number(value));
    const docByBranch = new Map(docs.map((row) => [row.branchId, row]));
    const custByBranch = new Map(customers.map((row) => [row.branchId, row]));
    const staffByBranch = new Map(staff.map((row) => [row.branchId, row]));
    const openByBranch = new Map(openCredit.map((row) => [row.branchId, row]));
    const overdueByBranch = new Map(overdueCredit.map((row) => [row.branchId, row]));
    const issuedByBranch = new Map(issuedCredit.map((row) => [row.branchId, row]));

    const branchReports: BranchReport[] = branches.map((branch) => {
      const doc = docByBranch.get(branch.id);
      const open = openByBranch.get(branch.id);
      const overdue = overdueByBranch.get(branch.id);
      const issued = issuedByBranch.get(branch.id);
      return {
        branchId: branch.id,
        branchName: branch.name,
        isPrimary: branch.isPrimary,
        customers: custByBranch.get(branch.id)?._count._all ?? 0,
        staff: staffByBranch.get(branch.id)?._count._all ?? 0,
        salesTotal: num(doc?._sum.totalSold),
        invoicesOutstanding: num(doc?._sum.balance),
        creditIssuedCount: issued?._count._all ?? 0,
        creditIssuedAmount: num(issued?._sum.creditAmount),
        creditOutstanding: num(open?._sum.creditAmount) - num(open?._sum.repaidTotal),
        creditOverdue: num(overdue?._sum.creditAmount) - num(overdue?._sum.repaidTotal)
      };
    });

    const totals = branchReports.reduce(
      (acc, branch) => ({
        customers: acc.customers + branch.customers,
        staff: acc.staff + branch.staff,
        salesTotal: acc.salesTotal + branch.salesTotal,
        invoicesOutstanding: acc.invoicesOutstanding + branch.invoicesOutstanding,
        creditIssuedCount: acc.creditIssuedCount + branch.creditIssuedCount,
        creditIssuedAmount: acc.creditIssuedAmount + branch.creditIssuedAmount,
        creditOutstanding: acc.creditOutstanding + branch.creditOutstanding,
        creditOverdue: acc.creditOverdue + branch.creditOverdue
      }),
      {
        customers: 0,
        staff: 0,
        salesTotal: 0,
        invoicesOutstanding: 0,
        creditIssuedCount: 0,
        creditIssuedAmount: 0,
        creditOutstanding: 0,
        creditOverdue: 0
      }
    );

    return {
      scope: context.isOwner ? "OWNER" : "STAFF",
      branches: branchReports,
      totals
    };
  }
}
