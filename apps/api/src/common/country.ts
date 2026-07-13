const COUNTRY_NAMES: Record<string, string> = {
  NG: "Nigeria",
  GH: "Ghana",
  KE: "Kenya",
  ZA: "South Africa",
  US: "United States",
  GB: "United Kingdom"
};

/**
 * Renders a country reference as "Full Name (CODE)" — e.g. "Nigeria (NG)" —
 * for agreement documents. Falls back to the bare code for unknown values.
 */
export function countryLabel(code: string): string {
  const normalized = code.trim().toUpperCase();
  const name = COUNTRY_NAMES[normalized];
  return name ? `${name} (${normalized})` : normalized;
}
