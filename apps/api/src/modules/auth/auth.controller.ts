import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { ok } from "../../common/api-response";
import { AuthenticatedRequest, AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";
import { RequestVerificationDto } from "./dto/request-verification.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { VerifyPhoneDto } from "./dto/verify-phone.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("register")
  async register(@Body() body: RegisterDto) {
    return ok(await this.authService.register(body));
  }

  @Post("login")
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async login(@Body() body: LoginDto) {
    return ok(await this.authService.login(body));
  }

  @Post("refresh")
  async refresh(@Body() body: RefreshTokenDto) {
    return ok(await this.authService.refresh(body));
  }

  @Post("verify-email")
  async verifyEmail(@Body() body: VerifyEmailDto) {
    return ok(await this.authService.verifyEmail(body));
  }

  @Post("request-verification")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async requestVerification(@Body() body: RequestVerificationDto) {
    return ok(await this.authService.requestVerification(body));
  }

  @Post("verify-phone")
  async verifyPhone(@Body() body: VerifyPhoneDto) {
    return ok(await this.authService.verifyPhone(body));
  }

  @Post("forgot-password")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return ok(await this.authService.forgotPassword(body));
  }

  @Post("reset-password")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async resetPassword(@Body() body: ResetPasswordDto) {
    return ok(await this.authService.resetPassword(body));
  }

  @Get("me")
  @UseGuards(AuthGuard)
  async me(@Req() request: AuthenticatedRequest) {
    return ok(await this.authService.getSessionUser(request.user.sub));
  }
}
