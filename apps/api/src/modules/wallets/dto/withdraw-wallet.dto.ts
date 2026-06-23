import { IsString, Min, MinLength } from "class-validator";

export class WithdrawWalletDto {
  @Min(100)
  amount!: number;

  @IsString()
  @MinLength(8)
  idempotencyKey!: string;
}
