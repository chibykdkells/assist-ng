import { IsBoolean, IsDateString, IsEmail, IsOptional, IsPhoneNumber, IsString, Min } from "class-validator";

export class CreateP2PAgreementDto {
  @IsEmail()
  borrowerEmail!: string;

  @Min(100)
  principalAmount!: number;

  @Min(0)
  @IsOptional()
  interestAmount?: number;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsDateString()
  dueAt!: string;

  @IsPhoneNumber()
  @IsOptional()
  borrowerPhone?: string;

  @IsBoolean()
  @IsOptional()
  borrowerWhatsappOptIn?: boolean;
}
