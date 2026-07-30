import { Transform } from "class-transformer";
import { IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsPhoneNumber, IsString, Min, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class CreateTradeCreditAgreementDto {
  @IsEmail()
  @IsOptional()
  buyerEmail?: string;

  // Used when the buyer is not on Assist yet: names the invited placeholder
  // account so the supplier's debtor book shows a real name, not an email.
  @IsString()
  @MinLength(2)
  @IsOptional()
  buyerName?: string;

  @IsString()
  @MinLength(5)
  goodsDescription!: string;

  @IsIn(["GOODS", "SERVICE"])
  @IsOptional()
  agreementType?: "GOODS" | "SERVICE";

  @IsString()
  @MinLength(5)
  @IsOptional()
  slaSummary?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  governingLawCountry?: string;

  @IsString()
  @MinLength(80)
  @IsOptional()
  agreementDocumentBody?: string;

  @IsString()
  @IsOptional()
  invoiceDocumentId?: string;

  @Min(100)
  creditAmount!: number;

  @IsDateString()
  dueAt!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  @IsOptional()
  buyerPhone?: string;

  @IsBoolean()
  @IsOptional()
  buyerWhatsappOptIn?: boolean;

  @IsBoolean()
  @IsOptional()
  requireDirectDebit?: boolean;
}
