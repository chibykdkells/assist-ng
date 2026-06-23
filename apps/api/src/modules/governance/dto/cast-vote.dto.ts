import { IsEnum } from "class-validator";

export class CastVoteDto {
  @IsEnum(["APPROVE", "REJECT"])
  vote!: "APPROVE" | "REJECT";
}
