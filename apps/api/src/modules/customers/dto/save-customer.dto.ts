import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class SaveCustomerDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsString()
  @MinLength(7)
  phone!: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsIn(["MANUAL", "INVOICE", "INVOICE_SCAN"])
  @IsOptional()
  source?: "MANUAL" | "INVOICE" | "INVOICE_SCAN";
}
