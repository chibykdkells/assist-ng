/**
 * Single source of truth for brand identity and the primary domain.
 *
 * Naming policy:
 *  - `BRAND_NAME` ("Assist") is the customer-facing name — use it for the app
 *    name, logo alt text, emails, notifications, receipts, and every user
 *    communication.
 *  - `BRAND_LEGAL_NAME` ("Assist NG Investment Limited") appears ONLY where the
 *    legal entity is required: website footer, Terms of Service, Privacy Policy,
 *    and regulatory disclosures. Never in casual UI copy.
 *  - Links, QR codes, onboarding, API docs and support materials use the
 *    primary domain (`assist.africa` by default).
 *
 * The primary domain is env-configurable so new regional domains can be adopted
 * without a code change — set the relevant *_APP_URL / *_WEB_URL variable and
 * point DNS at the app.
 */
export const BRAND_NAME = "Assist";
export const BRAND_LEGAL_NAME = "Assist NG Investment Limited";
export const BRAND_PRIMARY_DOMAIN = "assist.africa";
export const BRAND_SUPPORT_EMAIL = "support@assist.africa";
export const BRAND_EMAIL_FROM = `${BRAND_NAME} <noreply@${BRAND_PRIMARY_DOMAIN}>`;

/**
 * Canonical public web origin (no trailing slash).
 *
 * Resolution order — each app supplies whichever variable its runtime inlines:
 *   NEXT_PUBLIC_APP_URL (web) → EXPO_PUBLIC_WEB_URL (mobile) → PUBLIC_APP_URL
 *   (server) → https://assist.africa.
 *
 * The member accesses are written as literals so Next.js and Expo statically
 * replace them at build time. In dev these variables carry the machine's LAN IP
 * so shared links open on a phone; in production they carry the live domain.
 */
export function primaryWebUrl(): string {
  const configured =
    (typeof process !== "undefined" &&
      (process.env.NEXT_PUBLIC_APP_URL ||
        process.env.EXPO_PUBLIC_WEB_URL ||
        process.env.PUBLIC_APP_URL)) ||
    "";
  const base = configured || `https://${BRAND_PRIMARY_DOMAIN}`;
  return base.replace(/\/+$/, "");
}

/** Build an absolute URL on the primary domain for `path`. */
export function brandUrl(path = "/"): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${primaryWebUrl()}${suffix}`;
}
