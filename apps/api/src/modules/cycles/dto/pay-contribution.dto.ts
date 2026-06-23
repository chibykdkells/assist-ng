import { IsString, MinLength } from "class-validator";

export class PayContributionDto {
  @IsString()
  @MinLength(8)
  idempotencyKey!: string;
}
