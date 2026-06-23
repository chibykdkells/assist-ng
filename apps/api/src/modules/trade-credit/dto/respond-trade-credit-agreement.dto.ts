import { IsEnum } from "class-validator";

export class RespondTradeCreditAgreementDto {
  @IsEnum(["ACCEPTED", "DECLINED"])
  status!: "ACCEPTED" | "DECLINED";
}
