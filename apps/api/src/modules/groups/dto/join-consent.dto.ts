import { IsEnum, IsString, MinLength } from "class-validator";

export class JoinConsentDto {
  @IsString()
  @MinLength(3)
  termsVersion!: string;

  @IsEnum(["TOP_UP", "DEDUCT_FROM_PAYOUT"])
  adminFeeMode!: "TOP_UP" | "DEDUCT_FROM_PAYOUT";
}
