import { IsString, MaxLength, MinLength } from "class-validator";

export class ImportCatalogDto {
  // Raw CSV text (parsed server-side). Capped so a pasted/uploaded file can't be
  // used to exhaust memory — ~1MB of CSV is tens of thousands of products.
  @IsString()
  @MinLength(1)
  @MaxLength(1_000_000)
  csv!: string;
}
