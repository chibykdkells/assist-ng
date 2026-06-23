import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsString, MinLength, ValidateNested } from "class-validator";

export class BulkCooperativeMemberEntryDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  firstName!: string;

  @IsString()
  @MinLength(1)
  lastName!: string;

  @IsString()
  @MinLength(8)
  phone!: string;
}

export class BulkAddCooperativeMembersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BulkCooperativeMemberEntryDto)
  members!: BulkCooperativeMemberEntryDto[];
}
