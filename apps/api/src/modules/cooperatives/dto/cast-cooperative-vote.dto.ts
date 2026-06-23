import { IsEnum } from "class-validator";

export class CastCooperativeVoteDto {
  @IsEnum(["APPROVE", "REJECT"])
  vote!: "APPROVE" | "REJECT";
}
