import { BadRequestException, Injectable } from "@nestjs/common";
import { IdentityVerificationDto } from "./dto/identity-verification.dto";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class VerificationsService {
  constructor(
    private readonly auditService: AuditService,
    private readonly prisma: PrismaService
  ) {}

  async getMine(userId: string) {
    const verification = await this.prisma.userVerification.findUnique({
      where: { userId }
    });

    return {
      verification: verification
        ? {
            identityVerified: Boolean(verification.identityVerifiedAt),
            financialProfileVerified: Boolean(verification.financialProfileVerifiedAt),
            trustVerified: false,
            selfieReference: verification.selfieReference
          }
        : null
    };
  }

  async verifyIdentity(userId: string, dto: IdentityVerificationDto) {
    const wallet = await this.prisma.wallet.findUnique({
      where: { userId }
    });
    if (!wallet) {
      throw new BadRequestException("Create a wallet before identity verification.");
    }

    const verifiedAt = new Date();

    const verification = await this.prisma.userVerification.upsert({
      where: { userId },
      update: {
        identityVerifiedAt: verifiedAt,
        selfieReference: dto.selfieReference
      },
      create: {
        userId,
        identityVerifiedAt: verifiedAt,
        selfieReference: dto.selfieReference
      }
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        verificationLevel: "LEVEL_1"
      }
    });

    await this.auditService.record({
      actorUserId: userId,
      action: "IDENTITY_VERIFIED",
      targetType: "UserVerification",
      targetId: verification.id,
      metadata: {
        storedSensitiveData: {
          nin: false,
          bvn: false
        }
      }
    });

    return {
      verification: {
        identityVerified: Boolean(verification.identityVerifiedAt),
        selfieReference: verification.selfieReference
      },
      storedSensitiveData: {
        nin: false,
        bvn: false
      },
      nextStep: "JOIN_GROUPS"
    };
  }
}
