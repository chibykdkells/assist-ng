import { Transform } from "class-transformer";
import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";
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
}
