import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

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

  // Logo as a data URL (data:image/...;base64,...); empty string clears it.
  // Capped ~1.4MB to bound the base64 stored inline on the profile row.
  @IsString()
  @MaxLength(1_400_000)
  @IsOptional()
  logo?: string;
}
