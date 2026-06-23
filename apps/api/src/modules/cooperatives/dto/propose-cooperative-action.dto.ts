import { IsString, MinLength } from "class-validator";

export class ProposeCooperativeActionDto {
  @IsString()
  targetMemberId!: string;

  @IsString()
  @MinLength(10)
  reason!: string;
}
