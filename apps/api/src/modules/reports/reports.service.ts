import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, ReportCategory, ReportStatus } from "@prisma/client";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateReportDto } from "./dto/create-report.dto";
import { ResolveReportDto } from "./dto/resolve-report.dto";

@Injectable()
export class ReportsService {
  constructor(
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly prisma: PrismaService
  ) {}

  async create(reporterId: string, dto: CreateReportDto) {
    const report = await this.prisma.report.create({
      data: {
        reporterId,
        category: dto.category,
        targetType: dto.targetType ?? "GENERAL",
        targetId: dto.targetId,
        description: dto.description
      }
    });

    await this.auditService.record({
      actorUserId: reporterId,
      action: "REPORT_FILED",
      targetType: "Report",
      targetId: report.id,
      metadata: { category: report.category, reportTargetType: report.targetType, reportTargetId: report.targetId }
    });

    return {
      report: this.toPublicReport(report),
      nextStep: "REPORT_SUBMITTED"
    };
  }

  async listMine(reporterId: string) {
    const reports = await this.prisma.report.findMany({
      where: { reporterId },
      orderBy: { createdAt: "desc" }
    });

    return { reports: reports.map((report) => this.toPublicReport(report)) };
  }

  /** Platform-admin triage queue, optionally filtered by status/category. */
  async list(filters: { status?: string; category?: string }) {
    const validStatuses: ReportStatus[] = ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"];
    const validCategories: ReportCategory[] = ["FRAUD", "PAYMENT_DISPUTE", "HARASSMENT", "MISCONDUCT", "OTHER"];
    const status = validStatuses.find((value) => value === filters.status);
    const category = validCategories.find((value) => value === filters.category);

    const where: Prisma.ReportWhereInput = {
      ...(status ? { status } : {}),
      ...(category ? { category } : {})
    };

    const reports = await this.prisma.report.findMany({
      where,
      include: {
        reporter: { select: { firstName: true, lastName: true, email: true } },
        assignedTo: { select: { firstName: true, lastName: true, email: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return { reports: reports.map((report) => this.toPublicReportWithNames(report)) };
  }

  async assign(reportId: string, platformAdminUserId: string) {
    const report = await this.getReportOrThrow(reportId);
    if (report.status !== "OPEN") {
      throw new ConflictException("Only open reports can be assigned.");
    }

    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: { status: "UNDER_REVIEW", assignedToId: platformAdminUserId }
    });

    await this.auditService.record({
      actorUserId: platformAdminUserId,
      action: "REPORT_ASSIGNED",
      targetType: "Report",
      targetId: reportId,
      metadata: {}
    });

    return { report: this.toPublicReport(updated) };
  }

  async resolve(reportId: string, platformAdminUserId: string, dto: ResolveReportDto) {
    const report = await this.getReportOrThrow(reportId);
    if (report.status === "RESOLVED" || report.status === "DISMISSED") {
      throw new ConflictException("This report has already been closed.");
    }
    if (report.assignedToId && report.assignedToId !== platformAdminUserId) {
      throw new ForbiddenException("This report is assigned to a different admin.");
    }

    const updated = await this.prisma.report.update({
      where: { id: reportId },
      data: {
        status: dto.status,
        resolutionNotes: dto.resolutionNotes,
        resolvedAt: new Date(),
        assignedToId: report.assignedToId ?? platformAdminUserId
      }
    });

    await this.auditService.record({
      actorUserId: platformAdminUserId,
      action: dto.status === "RESOLVED" ? "REPORT_RESOLVED" : "REPORT_DISMISSED",
      targetType: "Report",
      targetId: reportId,
      metadata: { resolutionNotes: dto.resolutionNotes }
    });

    await this.notificationsService.create({
      userId: report.reporterId,
      type: "SYSTEM",
      title: dto.status === "RESOLVED" ? "Your report was resolved" : "Your report was reviewed",
      body: dto.resolutionNotes,
      metadata: { reportId }
    });

    return { report: this.toPublicReport(updated) };
  }

  private async getReportOrThrow(reportId: string) {
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) {
      throw new NotFoundException("Report not found.");
    }
    return report;
  }

  private toPublicReport(report: {
    id: string;
    reporterId: string;
    category: string;
    targetType: string;
    targetId: string | null;
    description: string;
    status: string;
    assignedToId: string | null;
    resolutionNotes: string | null;
    createdAt: Date;
    resolvedAt: Date | null;
  }) {
    return {
      id: report.id,
      reporterId: report.reporterId,
      category: report.category,
      targetType: report.targetType,
      targetId: report.targetId,
      description: report.description,
      status: report.status,
      assignedToId: report.assignedToId,
      resolutionNotes: report.resolutionNotes,
      createdAt: report.createdAt.toISOString(),
      resolvedAt: report.resolvedAt?.toISOString() ?? null
    };
  }

  private toPublicReportWithNames(report: {
    id: string;
    reporterId: string;
    category: string;
    targetType: string;
    targetId: string | null;
    description: string;
    status: string;
    assignedToId: string | null;
    resolutionNotes: string | null;
    createdAt: Date;
    resolvedAt: Date | null;
    reporter: { firstName: string; lastName: string; email: string };
    assignedTo: { firstName: string; lastName: string; email: string } | null;
  }) {
    return {
      ...this.toPublicReport(report),
      reporterName: `${report.reporter.firstName} ${report.reporter.lastName}`,
      reporterEmail: report.reporter.email,
      assignedToName: report.assignedTo ? `${report.assignedTo.firstName} ${report.assignedTo.lastName}` : null
    };
  }
}
