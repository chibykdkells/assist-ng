import { BadRequestException, Injectable } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

// CAC registration numbers: RC (companies) or BN (business names) + digits.
const CAC_NUMBER_PATTERN = /^(RC|BN)?\s*-?\s*\d{6,8}$/i;

@Injectable()
export class BusinessProfileService {
  constructor(
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService
  ) {}

  async getMine(userId: string) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    return { profile: profile ? this.toPublicProfile(profile) : null };
  }

  /** Called from registration — a business account starts with just a name. */
  async ensure(userId: string, businessName: string) {
    return this.prisma.businessProfile.upsert({
      where: { userId },
      update: { businessName },
      create: { userId, businessName }
    });
  }

  async update(
    userId: string,
    input: { businessName?: string; cacNumber?: string; address?: string; logo?: string | null }
  ) {
    const existing = await this.prisma.businessProfile.findUnique({ where: { userId } });
    const cacNumber = input.cacNumber?.trim().toUpperCase() || undefined;
    // logo: a data URL to set, "" or null to clear, undefined to leave as-is.
    const logo = input.logo === undefined ? undefined : input.logo?.trim() || null;
    if (typeof logo === "string" && !logo.startsWith("data:image/")) {
      throw new BadRequestException("Logo must be an image.");
    }

    // Mock verification, same convention as identity/OTP in this environment:
    // a well-formed CAC number verifies immediately. The real integration is
    // a CAC lookup provider (e.g. via Mono/Dojah) confirming the RC/BN number
    // matches the business name before setting verifiedAt.
    const becomesVerified = Boolean(cacNumber && CAC_NUMBER_PATTERN.test(cacNumber));

    const profile = await this.prisma.businessProfile.upsert({
      where: { userId },
      update: {
        ...(input.businessName ? { businessName: input.businessName.trim() } : {}),
        ...(cacNumber ? { cacNumber } : {}),
        ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
        ...(logo !== undefined ? { logo } : {}),
        ...(becomesVerified && !existing?.verifiedAt ? { verifiedAt: new Date() } : {})
      },
      create: {
        userId,
        businessName: input.businessName?.trim() || "My Business",
        cacNumber,
        address: input.address?.trim() || null,
        logo: logo ?? null,
        verifiedAt: becomesVerified ? new Date() : null
      }
    });

    if (becomesVerified && !existing?.verifiedAt) {
      await this.auditService.record({
        actorUserId: userId,
        action: "IDENTITY_VERIFIED",
        targetType: "BusinessProfile",
        targetId: profile.id,
        metadata: { kind: "BUSINESS_CAC", cacNumber, storedSensitiveData: { nin: false, bvn: false } }
      });
    }

    return { profile: this.toPublicProfile(profile) };
  }

  /** Display name + badge state for customer-facing surfaces. */
  async getPublicIdentity(userId: string) {
    const profile = await this.prisma.businessProfile.findUnique({ where: { userId } });
    return {
      businessName: profile?.businessName ?? null,
      businessVerified: Boolean(profile?.verifiedAt)
    };
  }

  private toPublicProfile(profile: {
    businessName: string;
    cacNumber: string | null;
    address: string | null;
    logo?: string | null;
    verifiedAt: Date | null;
  }) {
    return {
      businessName: profile.businessName,
      cacNumber: profile.cacNumber,
      address: profile.address,
      logo: profile.logo ?? null,
      verified: Boolean(profile.verifiedAt),
      verifiedAt: profile.verifiedAt?.toISOString() ?? null
    };
  }
}
