import { IsEnum } from "class-validator";

export class ReviewJoinRequestDto {
  @IsEnum(["APPROVED", "DECLINED"])
  status!: "APPROVED" | "DECLINED";
}
