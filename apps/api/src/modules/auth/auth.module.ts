import { forwardRef, Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuditModule } from "../audit/audit.module";
import { BusinessProfileModule } from "../business-profile/business-profile.module";
import { UsersModule } from "../users/users.module";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { OtpService } from "./otp.service";
import { RolesGuard } from "./roles.guard";

@Module({
  imports: [
    forwardRef(() => AuditModule),
    forwardRef(() => BusinessProfileModule),
    PrismaModule,
    UsersModule,
    JwtModule.register({})
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, OtpService, RolesGuard],
  exports: [AuthGuard, RolesGuard, JwtModule]
})
export class AuthModule {}
