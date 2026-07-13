import { IsOptional, IsString, MaxLength, MinLength } from "class-validator";

/**
 * Public accept: the invited customer confirms the agreement straight from the
 * share link with no signup or login. The unguessable agreement id is the
 * access token; the document hash pins acceptance to the exact text they saw.
 * An optional name is captured for the supplier's record.
 */
export class AcceptPublicTradeCreditAgreementDto {
  @IsString()
  @MinLength(32)
  acceptedDocumentHash!: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  acceptedByName?: string;
}
