import { IsPhoneNumber, IsString, MinLength } from "class-validator";

export class VerifyPhoneDto {
  @IsPhoneNumber()
  phone!: string;

  @IsString()
  @MinLength(4)
  otp!: string;
}

