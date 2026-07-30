import { IsDateString, IsEnum, IsOptional, IsString, Min, MinLength } from "class-validator";

export class MakeP2PRepaymentDto {
  @Min(1)
  amount!: number;

  @IsString()
  @MinLength(8)
  idempotencyKey!: string;

  /**
   * How the payment reached the payee. WALLET moves money through Assist here
   * and settles immediately; anything else is a payment made OUTSIDE Assist that
   * the payer is reporting, and settles only once the payee confirms it.
   * Defaults to WALLET so existing callers are unaffected.
   */
  @IsEnum(["WALLET", "BANK_TRANSFER", "CASH", "OTHER"])
  @IsOptional()
  method?: "WALLET" | "BANK_TRANSFER" | "CASH" | "OTHER";

  /** Payer's own reference for an off-platform payment (bank ref, teller no). */
  @IsString()
  @IsOptional()
  payerReference?: string;

  /** When the off-platform payment was actually made; defaults to now. */
  @IsDateString()
  @IsOptional()
  paidAt?: string;
}
