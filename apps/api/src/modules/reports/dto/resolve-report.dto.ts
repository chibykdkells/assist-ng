import { IsEnum, IsString, MinLength } from "class-validator";

export class ResolveReportDto {
  @IsEnum(["RESOLVED", "DISMISSED"])
  status!: "RESOLVED" | "DISMISSED";

  @IsString()
  @MinLength(5)
  resolutionNotes!: string;
}
