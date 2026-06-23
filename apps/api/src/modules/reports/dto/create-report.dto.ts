import { IsEnum, IsOptional, IsString, MinLength } from "class-validator";

const reportCategories = ["FRAUD", "PAYMENT_DISPUTE", "HARASSMENT", "MISCONDUCT", "OTHER"] as const;

export class CreateReportDto {
  @IsEnum(reportCategories)
  category!: (typeof reportCategories)[number];

  @IsString()
  @IsOptional()
  targetType?: string;

  @IsString()
  @IsOptional()
  targetId?: string;

  @IsString()
  @MinLength(10)
  description!: string;
}
