import { IsDateString, IsNotEmpty, IsString, MinLength } from "class-validator";

export class CreateWalletDto {
  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsDateString()
  dateOfBirth!: string;

  @IsString()
  @IsNotEmpty()
  state!: string;

  @IsString()
  @IsNotEmpty()
  lga!: string;

  @IsString()
  @IsNotEmpty()
  city!: string;

  @IsString()
  @MinLength(6)
  address!: string;
}

