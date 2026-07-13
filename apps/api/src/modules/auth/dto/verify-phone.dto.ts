import { Transform } from "class-transformer";
import { IsPhoneNumber, IsString, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class VerifyPhoneDto {
  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  phone!: string;

  @IsString()
  @MinLength(4)
  otp!: string;
}
