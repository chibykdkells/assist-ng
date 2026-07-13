import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { UserRole } from "@assist/shared";
import { getJwtSecret } from "./jwt-secrets";

type HttpRequest = {
  headers: {
    authorization?: string;
  };
};

export type AuthenticatedRequest = HttpRequest & {
  user: {
    sub: string;
    role: UserRole;
  };
};

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException("Missing bearer token.");
    }

    try {
      request.user = await this.jwtService.verifyAsync(token, {
        secret: getJwtSecret(this.configService, "JWT_ACCESS_SECRET")
      });
      return true;
    } catch {
      throw new UnauthorizedException("Invalid or expired token.");
    }
  }

  private extractBearerToken(request: HttpRequest) {
    const authorization = request.headers.authorization;
    if (!authorization) {
      return null;
    }

    const [type, token] = authorization.split(" ");
    return type === "Bearer" ? token : null;
  }
}
