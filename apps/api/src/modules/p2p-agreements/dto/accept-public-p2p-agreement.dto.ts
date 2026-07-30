import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsPhoneNumber, IsString, MinLength } from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

export class AcceptPublicP2PAgreementDto {
  @IsEmail()
  email!: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  phone!: string;

  @IsString()
  @MinLength(8)
  @IsOptional()
  password?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  firstName?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  lastName?: string;

  @IsString()
  @MinLength(32)
  acceptedDocumentHash!: string;
}
