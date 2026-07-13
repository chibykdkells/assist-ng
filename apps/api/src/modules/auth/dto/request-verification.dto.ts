import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsPhoneNumber } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class RequestVerificationDto {
  @IsEmail()
  @IsOptional()
  email?: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  @IsOptional()
  phone?: string;
}
