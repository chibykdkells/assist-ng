import { Transform, Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested
} from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class RecordDocumentItemDto {
  @IsString()
  description!: string;

  @IsString()
  @IsOptional()
  quantity?: string;

  @IsString()
  @IsOptional()
  unitCost?: string;
}

export class RecordDocumentDto {
  @IsString()
  @MinLength(2)
  customerName!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsString()
  @IsOptional()
  customerPhone?: string;

  @IsEmail()
  @IsOptional()
  customerEmail?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordDocumentItemDto)
  @IsOptional()
  items?: RecordDocumentItemDto[];

  @Min(1)
  totalSold!: number;

  @Min(0)
  @IsOptional()
  amountPaid?: number;

  @IsIn(["PDF", "WHATSAPP"])
  @IsOptional()
  channel?: "PDF" | "WHATSAPP";

  @IsBoolean()
  @IsOptional()
  fromScan?: boolean;
}
