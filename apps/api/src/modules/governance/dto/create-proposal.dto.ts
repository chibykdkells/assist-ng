import { ArrayMinSize, IsArray, IsString } from "class-validator";

export class CreateProposalDto {
  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  proposedOrder!: string[];
}
