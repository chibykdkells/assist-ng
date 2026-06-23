import { IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class CommunityTrustSignalDto {
  @IsEnum(["ENDORSEMENT", "CONCERN"])
  signalType!: "ENDORSEMENT" | "CONCERN";

  @IsOptional()
  @IsString()
  @MaxLength(240)
  message?: string;
}
