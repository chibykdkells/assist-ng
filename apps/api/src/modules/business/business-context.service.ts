import { Injectable } from "@nestjs/common";
import type { BusinessStaffRole } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/**
 * The business an actor belongs to and what they can see within it. An OWNER
 * (GROUP_ADMIN) sees every branch; a STAFF member sees only their own branch.
 * Other roles (individuals, cooperatives) resolve to null.
 */
export type BusinessContext = {
  ownerId: string;
  isOwner: boolean;
  branchId: string | null;
  staffRole: BusinessStaffRole | null;
  visibleBranchIds: string[];
};

@Injectable()
export class BusinessContextService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(userId: string): Promise<BusinessContext | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) {
      return null;
    }

    if (user.role === "GROUP_ADMIN") {
      const branches = await this.prisma.businessBranch.findMany({
        where: { ownerId: userId },
        select: { id: true }
      });
      return {
        ownerId: userId,
        isOwner: true,
        branchId: null,
        staffRole: null,
        visibleBranchIds: branches.map((branch) => branch.id)
      };
    }

    if (user.role === "BUSINESS_STAFF") {
      const staff = await this.prisma.businessStaff.findUnique({
        where: { userId },
        select: { ownerId: true, branchId: true, role: true, isActive: true }
      });
      if (!staff || !staff.isActive) {
        return null;
      }
      return {
        ownerId: staff.ownerId,
        isOwner: false,
        branchId: staff.branchId,
        staffRole: staff.role,
        visibleBranchIds: [staff.branchId]
      };
    }

    return null;
  }

  /**
   * A Prisma `where` fragment that limits a query to the branches the actor can
   * see. Owner → no branch filter (all branches). Staff → only their branch.
   */
  branchScopeWhere(context: BusinessContext): { branchId?: string } {
    return context.isOwner ? {} : { branchId: context.branchId ?? "__none__" };
  }

  /**
   * For a write on behalf of a business: which owner id the record belongs to
   * and which branch it should be attributed to. A staff member's records
   * belong to their employer and their branch; an owner's records belong to
   * them and default to their primary branch. Non-business actors fall back to
   * themselves with no branch.
   */
  async resolveOwnerScope(userId: string): Promise<{ ownerId: string; branchId: string | null }> {
    const context = await this.resolve(userId);
    if (!context) {
      return { ownerId: userId, branchId: null };
    }
    if (!context.isOwner) {
      return { ownerId: context.ownerId, branchId: context.branchId };
    }
    const primary = await this.prisma.businessBranch.findFirst({
      where: { ownerId: context.ownerId },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      select: { id: true }
    });
    return { ownerId: context.ownerId, branchId: primary?.id ?? null };
  }
}
