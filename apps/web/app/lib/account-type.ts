export type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

/**
 * Account type governs which features each account sees:
 *  - INDIVIDUAL: groups, cooperatives (join), personal lending, trade credit (buyer side)
 *  - BUSINESS: trade credit, trade agreements — no groups/cooperatives
 *  - COOPERATIVE: cooperatives, contribution circles — no trade credit
 */

/** Persisted signup-server roles map 1:1 to account types. */
export function accountTypeFromRole(role: string | undefined | null): AccountType {
  // Branch staff operate the business surface too, scoped to their branch.
  if (role === "GROUP_ADMIN" || role === "BUSINESS_STAFF") return "BUSINESS";
  if (role === "COOPERATIVE_ADMIN") return "COOPERATIVE";
  // INDIVIDUAL_USER, PLATFORM_ADMIN, or unknown → full individual surface.
  return "INDIVIDUAL";
}

/** The role a new account should be created with for a chosen account type. */
export function roleForAccountType(type: AccountType): "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN" {
  if (type === "BUSINESS") return "GROUP_ADMIN";
  if (type === "COOPERATIVE") return "COOPERATIVE_ADMIN";
  return "INDIVIDUAL_USER";
}
