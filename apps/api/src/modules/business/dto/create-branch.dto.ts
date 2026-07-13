import { Transform } from "class-transformer";
import { IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class CreateBranchDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(12)
  code?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  address?: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsString()
  @IsOptional()
  phone?: string;

  // Per-agreement trade-credit ceiling for staff at this branch. Omit or send
  // null for no limit.
  @IsNumber()
  @Min(0)
  @IsOptional()
  creditLimit?: number | null;
}
