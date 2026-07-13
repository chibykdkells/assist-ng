import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

type CreateUserInput = {
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  role?: "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN";
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateUserInput) {
    return this.prisma.user.create({
      data: input
    });
  }

  /**
   * Turns an invited placeholder (created when a supplier documented a debt
   * for someone not yet on Assist) into a real account. The user id is
   * preserved, so every agreement, notification, and score event recorded
   * against the invitation is already theirs the moment they register.
   */
  claimPlaceholder(id: string, input: CreateUserInput) {
    return this.prisma.user.update({
      where: { id },
      data: {
        email: input.email,
        phone: input.phone,
        firstName: input.firstName,
        lastName: input.lastName,
        passwordHash: input.passwordHash,
        role: input.role ?? "INDIVIDUAL_USER",
        isPlaceholder: false
      }
    });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email }
    });
  }

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id }
    });
  }

  findByEmailOrPhone(email: string, phone: string) {
    return this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { phone }]
      }
    });
  }

  markLogin(id: string) {
    return this.prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() }
    });
  }

  updatePassword(id: string, passwordHash: string) {
    return this.prisma.user.update({
      where: { id },
      data: { passwordHash }
    });
  }

  async markEmailVerified(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    return this.prisma.user.update({
      where: { email },
      data: { emailVerifiedAt: user.emailVerifiedAt ?? new Date() }
    });
  }

  async markPhoneVerified(phone: string) {
    const user = await this.prisma.user.findUnique({
      where: { phone }
    });
    if (!user) {
      throw new NotFoundException("User not found.");
    }

    return this.prisma.user.update({
      where: { phone },
      data: { phoneVerifiedAt: user.phoneVerifiedAt ?? new Date() }
    });
  }
}
