import { Transform } from "class-transformer";
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Max,
  Min,
  MinLength
} from "class-validator";
import { normalizePhoneInput } from "../../../common/phone";

/**
 * `borrower*` field names are kept across every agreement type: the borrower is
 * the party who owes, which for a tenancy is the tenant and for an installment
 * sale the buyer. Renaming them would churn the public API and the mobile
 * client for no behavioural gain.
 */
export class CreateP2PAgreementDto {
  @IsEnum(["LENDING", "RENT", "SERVICE", "INSTALLMENT", "SALARY_ADVANCE"])
  @IsOptional()
  agreementType?: "LENDING" | "RENT" | "SERVICE" | "INSTALLMENT" | "SALARY_ADVANCE";

  @IsEmail()
  @IsOptional()
  borrowerEmail?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  borrowerName?: string;

  /** Per-period amount for scheduled types; the whole sum for one-off types. */
  @Min(100)
  principalAmount!: number;

  /** Lender opt-in for interest, like a group's admin-fee toggle. */
  @IsBoolean()
  @IsOptional()
  interestEnabled?: boolean;

  @Min(0)
  @IsOptional()
  interestAmount?: number;

  /** Property address, goods, scope of work, or role — depends on the type. */
  @IsString()
  @MinLength(2)
  @IsOptional()
  subjectReference?: string;

  @Min(0)
  @IsOptional()
  depositAmount?: number;

  @IsEnum(["ONE_OFF", "MONTHLY", "QUARTERLY", "ANNUAL"])
  @IsOptional()
  scheduleFrequency?: "ONE_OFF" | "MONTHLY" | "QUARTERLY" | "ANNUAL";

  /** Number of periods in the schedule — 2 for a 2-year annual tenancy. */
  @IsInt()
  @Min(1)
  @Max(120)
  @IsOptional()
  periodCount?: number;

  /** First day of the first period. Required for scheduled types. */
  @IsDateString()
  @IsOptional()
  startAt?: string;

  @IsString()
  @IsOptional()
  purpose?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  governingLawCountry?: string;

  @IsString()
  @MinLength(80)
  @IsOptional()
  agreementDocumentBody?: string;

  /**
   * Final due date. Optional for scheduled types, where it is derived from the
   * last period rather than supplied.
   */
  @IsDateString()
  @IsOptional()
  dueAt?: string;

  @Transform(({ value }) => normalizePhoneInput(value))
  @IsPhoneNumber()
  @IsOptional()
  borrowerPhone?: string;

  @IsBoolean()
  @IsOptional()
  borrowerWhatsappOptIn?: boolean;

  @IsBoolean()
  @IsOptional()
  requireDirectDebit?: boolean;
}
