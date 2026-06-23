import { IsEnum } from "class-validator";

export class RespondP2PAgreementDto {
  @IsEnum(["ACCEPTED", "DECLINED"])
  status!: "ACCEPTED" | "DECLINED";
}
