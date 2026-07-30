import { createHash, randomInt } from "node:crypto";
import { BadRequestException, Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { VerificationPurpose } from "@prisma/client";
import { BRAND_EMAIL_FROM } from "@assist/shared";
import { PrismaService } from "../prisma/prisma.service";

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/**
 * Server-generated one-time codes. This replaces the launch-blocking mock
 * where any 4+ character string verified any account or reset any password:
 * codes are random 6-digit values, stored only as hashes, expire after 10
 * minutes, and lock after 5 wrong attempts.
 *
 * Delivery is pluggable via SMS_PROVIDER / EMAIL_PROVIDER:
 *  - "mock" (dev/demo): the code is logged and returned as `devCode` so
 *    flows complete without a real inbox. Refuses to run in production.
 *  - "termii" (SMS): real delivery via the Termii SMS API.
 *  - "resend" (email): real delivery via the Resend transactional email API.
 * A provider selected without its credentials fails fast rather than
 * silently dropping codes.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService
  ) {}

  async issue(identifier: string, purpose: VerificationPurpose): Promise<{ devCode?: string }> {
    const code = String(randomInt(100000, 1000000));

    // Any previous unconsumed code for this identifier+purpose dies now —
    // exactly one active code at a time.
    await this.prisma.verificationToken.deleteMany({
      where: { identifier, purpose, consumedAt: null }
    });
    await this.prisma.verificationToken.create({
      data: {
        identifier,
        purpose,
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS)
      }
    });

    return this.deliver(identifier, purpose, code);
  }

  async verify(identifier: string, purpose: VerificationPurpose, code: string): Promise<void> {
    const token = await this.prisma.verificationToken.findFirst({
      where: { identifier, purpose, consumedAt: null },
      orderBy: { createdAt: "desc" }
    });

    if (!token) {
      throw new BadRequestException("No active code for this account. Request a new one.");
    }
    if (token.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException("This code has expired. Request a new one.");
    }
    if (token.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException("Too many wrong attempts. Request a new code.");
    }

    if (token.codeHash !== hashCode(code)) {
      await this.prisma.verificationToken.update({
        where: { id: token.id },
        data: { attempts: { increment: 1 } }
      });
      throw new UnauthorizedException("Incorrect code.");
    }

    await this.prisma.verificationToken.update({
      where: { id: token.id },
      data: { consumedAt: new Date() }
    });
  }

  private async deliver(
    identifier: string,
    purpose: VerificationPurpose,
    code: string
  ): Promise<{ devCode?: string }> {
    const isSms = purpose === "PHONE_VERIFY";
    const providerKey = isSms ? "SMS_PROVIDER" : "EMAIL_PROVIDER";
    const provider = (this.configService.get<string>(providerKey) ?? "mock").toLowerCase();

    if (provider === "mock") {
      if (process.env.NODE_ENV === "production") {
        throw new Error(`${providerKey} is set to "mock" — a real delivery provider is required in production.`);
      }
      this.logger.log(`[mock ${providerKey}] ${purpose} code for ${identifier}: ${code}`);
      return { devCode: code };
    }

    if (isSms && provider === "termii") {
      await this.sendViaTermii(identifier, this.smsMessage(code));
      return {};
    }
    if (!isSms && provider === "resend") {
      await this.sendViaResend(identifier, purpose, code);
      return {};
    }

    throw new Error(
      `${providerKey} "${provider}" has no delivery implementation yet. Implement it in OtpService.deliver().`
    );
  }

  private smsMessage(code: string): string {
    return `Your Assist verification code is ${code}. It expires in 10 minutes. Do not share it with anyone.`;
  }

  /** Termii SMS API (https://developers.termii.com). */
  private async sendViaTermii(phone: string, message: string): Promise<void> {
    const apiKey = this.configService.get<string>("TERMII_API_KEY");
    if (!apiKey) {
      throw new Error("TERMII_API_KEY must be set to send SMS via Termii.");
    }
    const baseUrl = this.configService.get<string>("TERMII_BASE_URL") ?? "https://api.ng.termii.com";
    const senderId = this.configService.get<string>("TERMII_SENDER_ID") ?? "Assist";

    const response = await fetch(`${baseUrl}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        // Termii expects a bare international number (e.g. 2348031234567).
        to: phone.replace(/^\+/, ""),
        from: senderId,
        sms: message,
        type: "plain",
        channel: "generic"
      })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      this.logger.error(`Termii SMS delivery failed (${response.status}): ${detail}`);
      throw new Error("Could not send the verification SMS. Please try again shortly.");
    }
  }

  /** Resend transactional email API (https://resend.com/docs). */
  private async sendViaResend(email: string, purpose: VerificationPurpose, code: string): Promise<void> {
    const apiKey = this.configService.get<string>("RESEND_API_KEY");
    if (!apiKey) {
      throw new Error("RESEND_API_KEY must be set to send email via Resend.");
    }
    const from = this.configService.get<string>("EMAIL_FROM") ?? BRAND_EMAIL_FROM;
    const subject =
      purpose === "PASSWORD_RESET" ? "Your Assist password reset code" : "Verify your Assist email";

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: email,
        subject,
        text: `Your Assist code is ${code}. It expires in 10 minutes. If you didn't request this, you can ignore this email.`
      })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      this.logger.error(`Resend email delivery failed (${response.status}): ${detail}`);
      throw new Error("Could not send the verification email. Please try again shortly.");
    }
  }
}
