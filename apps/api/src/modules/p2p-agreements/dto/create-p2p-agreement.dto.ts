import { Transform } from "class-transformer";
import { IsBoolean, IsDateString, IsEmail, IsOptional, IsPhoneNumber, IsString, Min, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class CreateP2PAgreementDto {
  @IsEmail()
  @IsOptional()
  borrowerEmail?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  borrowerName?: string;

  @Min(100)
  principalAmount!: number;

  @Min(0)
  @IsOptional()
  interestAmount?: number;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  governingLawCountry?: string;

  @IsString()
  @MinLength(80)
  @IsOptional()
  agreementDocumentBody?: string;

  @IsDateString()
  dueAt!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  @IsOptional()
  borrowerPhone?: string;

  @IsBoolean()
  @IsOptional()
  borrowerWhatsappOptIn?: boolean;
}
