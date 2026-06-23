import { IsEmail, IsOptional, IsString, MaxLength } from "class-validator";

export class InviteMemberDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  @MaxLength(280)
  message?: string;
}
