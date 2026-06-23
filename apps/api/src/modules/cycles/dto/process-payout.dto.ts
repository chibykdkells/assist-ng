import { IsString, MinLength } from "class-validator";

export class ProcessPayoutDto {
  @IsString()
  @MinLength(8)
  idempotencyKey!: string;
}
