import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { UserRole } from "@assist/shared";
import * as bcrypt from "bcryptjs";
import { AuditService } from "../audit/audit.service";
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
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    const existing = await this.usersService.findByEmailOrPhone(email, dto.phone);
    if (existing) {
      throw new ConflictException("A user with this email or phone already exists.");
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.create({
      email,
      phone: dto.phone,
      firstName: dto.firstName,
      lastName: dto.lastName,
      passwordHash,
      role: dto.role ?? "INDIVIDUAL_USER"
    });
    await this.auditService.record({
      actorUserId: user.id,
      action: "USER_REGISTERED",
      targetType: "User",
      targetId: user.id,
      metadata: {
        email: user.email,
        phone: user.phone,
        role: user.role
      }
    });

    return {
      user: this.toPublicUser(user),
      nextStep: "VERIFY_EMAIL_AND_PHONE"
    };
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
    const user = await this.usersService.markEmailVerified(dto.email.toLowerCase());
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
    const refreshSecret = this.configService.get<string>("JWT_REFRESH_SECRET") ?? "dev-refresh-secret";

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
    if (user) {
      await this.auditService.record({
        actorUserId: user.id,
        action: "PASSWORD_RESET_REQUESTED",
        targetType: "User",
        targetId: user.id,
        metadata: { email: user.email }
      });
      // Reset-token delivery is mocked in this environment — same convention
      // as email/phone verification: any 4+ character token is accepted.
    }
    return {
      nextStep: "RESET_PASSWORD" as const,
      message: "If an account exists for this email, a reset code has been sent."
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.usersService.findByEmail(dto.email.toLowerCase());
    if (!user) {
      throw new UnauthorizedException("Invalid reset code or email.");
    }
    // Mock-token validation: the DTO enforces >=4 characters, matching how
    // verify-email/verify-phone treat their tokens in this environment.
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
    const accessSecret = this.configService.get<string>("JWT_ACCESS_SECRET") ?? "dev-access-secret";
    const refreshSecret = this.configService.get<string>("JWT_REFRESH_SECRET") ?? "dev-refresh-secret";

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
    role: "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN" | "PLATFORM_ADMIN";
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
