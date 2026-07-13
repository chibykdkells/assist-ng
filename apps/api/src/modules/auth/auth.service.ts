import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { UserRole } from "@assist/shared";
import * as bcrypt from "bcryptjs";
import { AuditService } from "../audit/audit.service";
import { BusinessProfileService } from "../business-profile/business-profile.service";
import { getJwtSecret } from "./jwt-secrets";
import { OtpService } from "./otp.service";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { VerifyPhoneDto } from "./dto/verify-phone.dto";
import { UsersService } from "../users/users.service";

@Injectable()
export class AuthService {
  constructor(
    private readonly auditService: AuditService,
    private readonly businessProfileService: BusinessProfileService,
    private readonly otpService: OtpService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    const existing = await this.usersService.findByEmailOrPhone(email, dto.phone);
    if (existing && !existing.isPlaceholder) {
      throw new ConflictException("A user with this email or phone already exists.");
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const input = {
      email,
      phone: dto.phone,
      firstName: dto.firstName,
      lastName: dto.lastName,
      passwordHash,
      role: dto.role ?? ("INDIVIDUAL_USER" as const)
    };
    // A placeholder means a business already documented a debt against this
    // email/phone — registering claims that account, so their agreement
    // history is waiting for them instead of starting from zero.
    const user = existing
      ? await this.usersService.claimPlaceholder(existing.id, input)
      : await this.usersService.create(input);
    if (dto.businessName?.trim()) {
      await this.businessProfileService.ensure(user.id, dto.businessName.trim());
    }
    await this.auditService.record({
      actorUserId: user.id,
      action: "USER_REGISTERED",
      targetType: "User",
      targetId: user.id,
      metadata: {
        email: user.email,
        phone: user.phone,
        role: user.role,
        claimedInvitation: Boolean(existing)
      }
    });

    const [emailIssue, phoneIssue] = await Promise.all([
      this.otpService.issue(user.email, "EMAIL_VERIFY"),
      this.otpService.issue(user.phone, "PHONE_VERIFY")
    ]);

    return {
      user: this.toPublicUser(user),
      nextStep: "VERIFY_EMAIL_AND_PHONE" as const,
      // Present only when delivery providers are mocked (never in
      // production): lets dev/demo flows complete without a real inbox.
      ...(emailIssue.devCode || phoneIssue.devCode
        ? { devVerification: { emailCode: emailIssue.devCode, phoneCode: phoneIssue.devCode } }
        : {})
    };
  }

  /**
   * Re-issues a verification code for an unverified email or phone — codes
   * expire after 10 minutes, so users need a way back in.
   */
  async requestVerification(dto: { email?: string; phone?: string }) {
    if (dto.email) {
      const user = await this.usersService.findByEmail(dto.email.toLowerCase());
      if (user && !user.emailVerifiedAt) {
        const issue = await this.otpService.issue(user.email, "EMAIL_VERIFY");
        return { message: "If that account needs verification, a code has been sent.", devCode: issue.devCode };
      }
    }
    if (dto.phone) {
      const user = await this.usersService.findByEmailOrPhone("", dto.phone);
      if (user && !user.phoneVerifiedAt) {
        const issue = await this.otpService.issue(user.phone, "PHONE_VERIFY");
        return { message: "If that account needs verification, a code has been sent.", devCode: issue.devCode };
      }
    }
    // Identical response whether or not the account exists — no enumeration.
    return { message: "If that account needs verification, a code has been sent." };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email.toLowerCase());
    if (!user) {
      throw new UnauthorizedException("Invalid email or password.");
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException("Invalid email or password.");
    }

    await this.usersService.markLogin(user.id);
    await this.auditService.record({
      actorUserId: user.id,
      action: "USER_LOGIN",
      targetType: "User",
      targetId: user.id,
      metadata: {
        email: user.email
      }
    });

    return {
      user: this.toPublicUser(user),
      tokens: await this.issueTokens(user.id, user.role)
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const email = dto.email.toLowerCase();
    await this.otpService.verify(email, "EMAIL_VERIFY", dto.token);
    const user = await this.usersService.markEmailVerified(email);
    await this.auditService.record({
      actorUserId: user.id,
      action: "EMAIL_VERIFIED",
      targetType: "User",
      targetId: user.id,
      metadata: {
        email: user.email
      }
    });
    return {
      user: this.toPublicUser(user),
      nextStep: user.phoneVerifiedAt ? "CREATE_WALLET" : "VERIFY_PHONE"
    };
  }

  async refresh(dto: RefreshTokenDto) {
    const refreshSecret = getJwtSecret(this.configService, "JWT_REFRESH_SECRET");

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; role: UserRole }>(
        dto.refreshToken,
        { secret: refreshSecret }
      );
      const user = await this.usersService.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException("Invalid refresh token.");
      }
      await this.auditService.record({
        actorUserId: user.id,
        action: "TOKEN_REFRESHED",
        targetType: "User",
        targetId: user.id
      });

      return {
        user: this.toPublicUser(user),
        tokens: await this.issueTokens(user.id, user.role)
      };
    } catch {
      throw new UnauthorizedException("Invalid refresh token.");
    }
  }

  async verifyPhone(dto: VerifyPhoneDto) {
    await this.otpService.verify(dto.phone, "PHONE_VERIFY", dto.otp);
    const user = await this.usersService.markPhoneVerified(dto.phone);
    await this.auditService.record({
      actorUserId: user.id,
      action: "PHONE_VERIFIED",
      targetType: "User",
      targetId: user.id,
      metadata: {
        phone: user.phone
      }
    });
    return {
      user: this.toPublicUser(user),
      nextStep: user.emailVerifiedAt ? "CREATE_WALLET" : "VERIFY_EMAIL"
    };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmail(dto.email.toLowerCase());
    // Always respond identically whether or not the account exists, so this
    // endpoint cannot be used to enumerate registered emails.
    let devCode: string | undefined;
    if (user) {
      const issue = await this.otpService.issue(user.email, "PASSWORD_RESET");
      devCode = issue.devCode;
      await this.auditService.record({
        actorUserId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        targetType: "User",
        targetId: user.id,
        metadata: { email: user.email }
      });
    }
    return {
      nextStep: "RESET_PASSWORD" as const,
      message: "If an account exists for this email, a reset code has been sent.",
      // Mock-delivery convenience only (never set in production). Note: its
      // presence reveals account existence, which is acceptable in dev.
      ...(devCode ? { devCode } : {})
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.toLowerCase();
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException("Invalid reset code or email.");
    }
    // Possession of the emailed code — not knowledge of the address — is
    // what authorizes the reset.
    await this.otpService.verify(email, "PASSWORD_RESET", dto.token);
    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.usersService.updatePassword(user.id, passwordHash);
    await this.auditService.record({
      actorUserId: user.id,
      action: "PASSWORD_RESET_COMPLETED",
      targetType: "User",
      targetId: user.id,
      metadata: { email: user.email }
    });
    return {
      nextStep: "LOGIN" as const,
      message: "Password updated. Sign in with your new password."
    };
  }

  async getSessionUser(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    return {
      user: this.toPublicUser(user)
    };
  }

  private async issueTokens(userId: string, role: UserRole) {
    const payload = { sub: userId, role };
    const accessSecret = getJwtSecret(this.configService, "JWT_ACCESS_SECRET");
    const refreshSecret = getJwtSecret(this.configService, "JWT_REFRESH_SECRET");

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret: accessSecret, expiresIn: "15m" }),
      this.jwtService.signAsync(payload, { secret: refreshSecret, expiresIn: "30d" })
    ]);

    return { accessToken, refreshToken };
  }

  private toPublicUser(user: {
    id: string;
    email: string;
    phone: string;
    firstName: string;
    lastName: string;
    role: UserRole;
    verificationLevel: "LEVEL_0" | "LEVEL_1" | "LEVEL_2" | "LEVEL_3";
    emailVerifiedAt: Date | null;
    phoneVerifiedAt: Date | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      verificationLevel: user.verificationLevel,
      emailVerified: Boolean(user.emailVerifiedAt),
      phoneVerified: Boolean(user.phoneVerifiedAt)
    };
  }
}
