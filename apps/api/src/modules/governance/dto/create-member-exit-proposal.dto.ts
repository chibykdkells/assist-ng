import { IsString, MinLength } from "class-validator";

export class CreateMemberExitProposalDto {
  @IsString()
  targetUserId!: string;

  @IsString()
  @MinLength(5)
  reason!: string;
}
