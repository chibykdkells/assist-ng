import { IsEnum } from "class-validator";

export class RespondCooperativeInvitationDto {
  @IsEnum(["ACCEPTED", "DECLINED"])
  status!: "ACCEPTED" | "DECLINED";
}
