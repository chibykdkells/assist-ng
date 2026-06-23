import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsPhoneNumber, IsString, MinLength } from "class-validator";

export class RegisterDto {
  @IsEmail()
  email!: string;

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
}
