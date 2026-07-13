import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class RegisterDto {
  @IsEmail()
  email!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  phone!: string;

  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsIn(["INDIVIDUAL_USER", "GROUP_ADMIN", "COOPERATIVE_ADMIN"])
  role?: "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN";

  // Business accounts sign up with the name customers know them by. The
  // entity details (CAC number, address) come later, in-app.
  @IsString()
  @MinLength(2)
  @IsOptional()
  businessName?: string;
}
