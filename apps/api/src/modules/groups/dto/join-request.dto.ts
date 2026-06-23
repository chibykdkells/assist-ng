import { IsOptional, IsString, MaxLength } from "class-validator";

export class JoinRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(280)
  message?: string;
}
