import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { BusinessBranch, BusinessStaff, Prisma, User } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";
import { BusinessContextService } from "./business-context.service";
import { CreateBranchDto } from "./dto/create-branch.dto";
import { CreateStaffDto } from "./dto/create-staff.dto";

@Injectable()
export class BusinessService {
  constructor(
    private readonly auditService: AuditService,
    private readonly businessContext: BusinessContextService,
    private readonly prisma: PrismaService
  ) {}

  /**
   * Every business has at least one branch. The first time an owner touches
   * the branch system we create their primary "Main" branch so existing
   * customers/agreements have a home.
   */
  async ensurePrimaryBranch(ownerId: string): Promise<BusinessBranch> {
    const existing = await this.prisma.businessBranch.findFirst({
      where: { ownerId },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
    });
    if (existing) {
      return existing;
    }
    return this.prisma.businessBranch.create({
      data: { ownerId, name: "Main Branch", isPrimary: true }
    });
  }

  async listBranches(userId: string) {
    const context = await this.requireBusiness(userId);
    if (context.isOwner) {
      await this.ensurePrimaryBranch(context.ownerId);
    }
    const branches = await this.prisma.businessBranch.findMany({
      where: {
        ownerId: context.ownerId,
        ...(context.isOwner ? {} : { id: context.branchId ?? "__none__" })
      },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }]
    });
    return {
      branches: branches.map((branch) => this.toPublicBranch(branch)),
      canManage: context.isOwner
    };
  }

  async createBranch(userId: string, dto: CreateBranchDto) {
    const context = await this.requireOwner(userId);
    await this.ensurePrimaryBranch(context.ownerId);
    const branch = await this.prisma.businessBranch.create({
      data: {
        ownerId: context.ownerId,
        name: dto.name.trim(),
        code: dto.code?.trim() || null,
        address: dto.address?.trim() || null,
        phone: dto.phone?.trim() || null
      }
    });
    await this.auditService.record({
      actorUserId: userId,
      action: "BUSINESS_BRANCH_CREATED",
      targetType: "BusinessBranch",
      targetId: branch.id,
      metadata: { name: branch.name }
    });
    return { branch: this.toPublicBranch(branch) };
  }

  async updateBranch(userId: string, branchId: string, dto: CreateBranchDto) {
    const context = await this.requireOwner(userId);
    await this.getOwnedBranchOrThrow(context.ownerId, branchId);
    const branch = await this.prisma.businessBranch.update({
      where: { id: branchId },
      data: {
        name: dto.name.trim(),
        code: dto.code?.trim() || null,
        address: dto.address?.trim() || null,
        phone: dto.phone?.trim() || null
      }
    });
    return { branch: this.toPublicBranch(branch) };
  }

  async listStaff(userId: string) {
    const context = await this.requireOwner(userId);
    const staff = await this.prisma.businessStaff.findMany({
      where: { ownerId: context.ownerId },
      orderBy: { createdAt: "asc" },
      include: { user: true, branch: true }
    });
    return { staff: staff.map((member) => this.toPublicStaff(member)) };
  }

  async createStaff(userId: string, dto: CreateStaffDto) {
    const context = await this.requireOwner(userId);
    const branch = await this.getOwnedBranchOrThrow(context.ownerId, dto.branchId);

    const staff = await this.prisma
      .$transaction(async (tx) => {
        const passwordHash = await bcrypt.hash(dto.password, 12);
        const now = new Date();
        // Owner-provisioned staff are trusted at creation (the owner vouches),
        // so their contact is marked verified — but they never hold a wallet;
        // all money runs through the owner's single wallet.
        const staffUser = await tx.user.create({
          data: {
            email: dto.email.trim().toLowerCase(),
            phone: dto.phone.trim(),
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            passwordHash,
            role: "BUSINESS_STAFF",
            emailVerifiedAt: now,
            phoneVerifiedAt: now
          }
        });
        return tx.businessStaff.create({
          data: {
            ownerId: context.ownerId,
            userId: staffUser.id,
            branchId: branch.id,
            role: dto.role ?? "CASHIER"
          },
          include: { user: true, branch: true }
        });
      })
      .catch((error: unknown) => {
        if (error instanceof Object && "code" in error && (error as Prisma.PrismaClientKnownRequestError).code === "P2002") {
          throw new ConflictException("A user with this email or phone already exists.");
        }
        throw error;
      });

    await this.auditService.record({
      actorUserId: userId,
      action: "BUSINESS_STAFF_CREATED",
      targetType: "BusinessStaff",
      targetId: staff.id,
      metadata: { branchId: branch.id, role: staff.role }
    });
    return { staff: this.toPublicStaff(staff) };
  }

  async setStaffActive(userId: string, staffId: string, isActive: boolean) {
    const context = await this.requireOwner(userId);
    const existing = await this.prisma.businessStaff.findUnique({ where: { id: staffId } });
    if (!existing || existing.ownerId !== context.ownerId) {
      throw new NotFoundException("Staff member not found.");
    }
    const staff = await this.prisma.businessStaff.update({
      where: { id: staffId },
      data: { isActive },
      include: { user: true, branch: true }
    });
    return { staff: this.toPublicStaff(staff) };
  }

  private async requireBusiness(userId: string) {
    const context = await this.businessContext.resolve(userId);
    if (!context) {
      throw new ForbiddenException("This account is not part of a business.");
    }
    return context;
  }

  private async requireOwner(userId: string) {
    const context = await this.requireBusiness(userId);
    if (!context.isOwner) {
      throw new ForbiddenException("Only the business owner can manage branches and staff.");
    }
    return context;
  }

  private async getOwnedBranchOrThrow(ownerId: string, branchId: string) {
    const branch = await this.prisma.businessBranch.findUnique({ where: { id: branchId } });
    if (!branch || branch.ownerId !== ownerId) {
      throw new BadRequestException("Branch not found for this business.");
    }
    return branch;
  }

  private toPublicBranch(branch: BusinessBranch) {
    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      address: branch.address,
      phone: branch.phone,
      isPrimary: branch.isPrimary,
      isActive: branch.isActive,
      createdAt: branch.createdAt.toISOString()
    };
  }

  private toPublicStaff(staff: BusinessStaff & { user: User; branch: BusinessBranch }) {
    return {
      id: staff.id,
      userId: staff.userId,
      name: `${staff.user.firstName} ${staff.user.lastName}`.trim(),
      email: staff.user.email,
      phone: staff.user.phone,
      role: staff.role,
      isActive: staff.isActive,
      branchId: staff.branchId,
      branchName: staff.branch.name,
      createdAt: staff.createdAt.toISOString()
    };
  }
}
