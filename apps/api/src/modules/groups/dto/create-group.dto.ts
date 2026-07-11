import {
  IsEnum,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength
} from "class-validator";

export class CreateGroupDto {
  @IsString()
  @MinLength(3)
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @Min(100)
  contributionAmount!: number;

  @IsEnum(["DAILY", "WEEKLY", "MONTHLY"])
  contributionFrequency!: "DAILY" | "WEEKLY" | "MONTHLY";

  // Optional. Omit/leave empty when the admin isn't yet sure how many members
  // will join: the group stays open to invites with no fixed cap until it is
  // started for contribution. When set, it caps how many members can join.
  @IsInt()
  @Min(2)
  @Max(200)
  @IsOptional()
  memberCap?: number;

  @IsEnum(["PUBLIC", "PRIVATE"])
  visibility!: "PUBLIC" | "PRIVATE";

  @IsEnum(["WALLET", "BANK_TRANSFER"])
  collectionMethod!: "WALLET" | "BANK_TRANSFER";

  @IsBoolean()
  adminFeeEnabled!: boolean;

  @Min(0)
  adminFeeAmount!: number;

  @IsEnum(["STANDARD", "ENHANCED", "PREMIUM_TRUST"])
  trustTier!: "STANDARD" | "ENHANCED" | "PREMIUM_TRUST";

  @IsEnum(["LENIENT", "STANDARD", "STRICT"])
  enforcementMode!: "LENIENT" | "STANDARD" | "STRICT";

  @IsEnum(["ROTATIONAL", "SAVINGS", "CONTRIBUTION_ONLY"])
  payoutMethod!: "ROTATIONAL" | "SAVINGS" | "CONTRIBUTION_ONLY";

  @IsEnum(["FIXED_ORDER", "RANDOM_DRAW", "ADMIN_ASSIGNED", "VOTING_BASED"])
  @IsOptional()
  payoutOrderMethod?: "FIXED_ORDER" | "RANDOM_DRAW" | "ADMIN_ASSIGNED" | "VOTING_BASED";

  @IsString()
  @IsOptional()
  cooperativeId?: string;
}
