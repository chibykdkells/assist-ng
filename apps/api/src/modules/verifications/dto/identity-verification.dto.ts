import { IsNotEmpty, IsString, Length } from "class-validator";

export class IdentityVerificationDto {
  @IsString()
  @Length(11, 11)
  nin!: string;

  @IsString()
  @Length(11, 11)
  bvn!: string;

  @IsString()
  @IsNotEmpty()
  selfieReference!: string;
}

