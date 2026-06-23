import { IsEmail, IsOptional, IsString } from "class-validator";

export class CreateCooperativeInvitationDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  message?: string;
}
