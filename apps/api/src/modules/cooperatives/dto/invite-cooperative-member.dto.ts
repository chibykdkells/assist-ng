import { IsEmail } from "class-validator";

export class InviteCooperativeMemberDto {
  @IsEmail()
  email!: string;
}
