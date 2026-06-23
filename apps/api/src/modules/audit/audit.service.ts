import { BadRequestException, Injectable } from "@nestjs/common";
import { AuditAction, type Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

type AuditLogFilters = {
  action?: string;
  targetType?: string;
  actorUserId?: string;
  take?: string;
};

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    actorUserId?: string;
    action: AuditAction;
    targetType: string;
    targetId?: string;
    metadata?: Prisma.InputJsonObject;
  }) {
    await this.prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        metadata: input.metadata
      }
    });
  }

  async listRecent(filters: AuditLogFilters = {}) {
    const action = this.parseAuditAction(filters.action);
    const take = this.parseTake(filters.take, 100);
    const where: Prisma.AuditLogWhereInput = {
      ...(action ? { action } : {}),
      ...(filters.targetType?.trim() ? { targetType: filters.targetType.trim() } : {}),
      ...(filters.actorUserId?.trim() ? { actorUserId: filters.actorUserId.trim() } : {})
    };

    const auditLogs = await this.prisma.auditLog.findMany({
      where,
      include: {
        actorUser: {
          select: {
            email: true,
            firstName: true,
            lastName: true
          }
        }
      },
      orderBy: { createdAt: "desc" },
      take
    });

    return {
      exportColumns: [
        "createdAt",
        "action",
        "actorUserId",
        "actorName",
        "actorEmail",
        "targetType",
        "targetId",
        "metadata"
      ],
      auditLogs: auditLogs.map((auditLog) => ({
        id: auditLog.id,
        actorUserId: auditLog.actorUserId,
        actorName: auditLog.actorUser
          ? `${auditLog.actorUser.firstName} ${auditLog.actorUser.lastName}`.trim()
          : null,
        actorEmail: auditLog.actorUser?.email ?? null,
        action: auditLog.action,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        metadata: this.toRecord(auditLog.metadata),
        createdAt: auditLog.createdAt.toISOString()
      }))
    };
  }

  private toRecord(value: Prisma.JsonValue): Record<string, unknown> | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    return value as Record<string, unknown>;
  }

  private parseAuditAction(action?: string): AuditAction | undefined {
    if (!action?.trim()) {
      return undefined;
    }

    const normalized = action.trim();
    if (!Object.values(AuditAction).includes(normalized as AuditAction)) {
      throw new BadRequestException("Unsupported audit action filter.");
    }

    return normalized as AuditAction;
  }

  private parseTake(take: string | undefined, fallback: number) {
    if (!take?.trim()) {
      return fallback;
    }

    const parsed = Number(take);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new BadRequestException("The take filter must be a positive integer.");
    }

    return Math.min(parsed, 100);
  }
}
