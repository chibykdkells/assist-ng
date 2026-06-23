import { IsBoolean, IsDateString, IsEmail, IsOptional, IsPhoneNumber, IsString, Min, MinLength } from "class-validator";

export class CreateTradeCreditAgreementDto {
  @IsEmail()
  buyerEmail!: string;

  @IsString()
  @MinLength(5)
  goodsDescription!: string;

  @Min(100)
  creditAmount!: number;

  @IsDateString()
  dueAt!: string;

  @IsPhoneNumber()
  @IsOptional()
  buyerPhone?: string;

  @IsBoolean()
  @IsOptional()
  buyerWhatsappOptIn?: boolean;
}
