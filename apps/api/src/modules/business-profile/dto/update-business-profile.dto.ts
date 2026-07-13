import { IsOptional, IsString, MinLength } from "class-validator";

export class UpdateBusinessProfileDto {
  @IsString()
  @MinLength(2)
  @IsOptional()
  businessName?: string;

  @IsString()
  @MinLength(6)
  @IsOptional()
  cacNumber?: string;

  @IsString()
  @IsOptional()
  address?: string;
}
