import { IsOptional, IsString, MinLength } from "class-validator";

export class CreateCooperativeDto {
  @IsString()
  @MinLength(3)
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  // Legal/compliance fields per Nigerian cooperative society registration
  // requirements (state Ministry of Commerce and Cooperatives certificate,
  // not a CAC "RC" number). Required — see
  // docs/34-slice-25-cooperative-legal-compliance-and-bulk-onboarding.md.
  @IsString()
  @MinLength(3)
  legalName!: string;

  @IsString()
  @MinLength(3)
  registrationNumber!: string;

  @IsString()
  @MinLength(3)
  tin!: string;

  // Mock reference only — no real file upload pipeline exists in this
  // codebase (selfieReference for identity verification is the same
  // pattern). Stores whatever the client sends as a stand-in for the
  // uploaded certificate.
  @IsString()
  @MinLength(3)
  registrationCertificateReference!: string;
}
