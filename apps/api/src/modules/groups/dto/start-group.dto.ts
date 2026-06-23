import { IsArray, IsOptional, IsString } from "class-validator";

export class StartGroupDto {
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  payoutOrder?: string[];
}
