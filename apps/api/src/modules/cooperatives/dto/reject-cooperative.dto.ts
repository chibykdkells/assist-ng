import { IsString, MinLength } from "class-validator";

export class RejectCooperativeDto {
  @IsString()
  @MinLength(5)
  reason!: string;
}
