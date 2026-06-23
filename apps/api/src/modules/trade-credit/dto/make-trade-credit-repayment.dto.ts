import { IsString, Min, MinLength } from "class-validator";

export class MakeTradeCreditRepaymentDto {
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(8)
  idempotencyKey!: string;
}
