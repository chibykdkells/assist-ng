import { ConfigService } from "@nestjs/config";

/**
 * Resolves a JWT signing secret from config. Development falls back to a
 * well-known dev value so the API can boot without an .env file, but
 * production must provide real secrets — booting with the dev fallback
 * there would let anyone forge tokens.
 */
export function getJwtSecret(
  configService: ConfigService,
  key: "JWT_ACCESS_SECRET" | "JWT_REFRESH_SECRET"
): string {
  const configured = configService.get<string>(key);
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${key} must be set in production.`);
  }
  return key === "JWT_ACCESS_SECRET" ? "dev-access-secret" : "dev-refresh-secret";
}
