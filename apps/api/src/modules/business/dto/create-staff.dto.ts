import { Transform } from "class-transformer";
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class CreateStaffDto {
  @IsString()
  @MinLength(1)
  firstName!: string;

  @IsString()
  @MinLength(1)
  lastName!: string;

  @IsEmail()
  email!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsString()
  phone!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  branchId!: string;

  @IsEnum(["MANAGER", "CASHIER"])
  @IsOptional()
  role?: "MANAGER" | "CASHIER";
}
