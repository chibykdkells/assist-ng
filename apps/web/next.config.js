/**
 * Domain strategy — all configurable, no code change to adopt a new domain.
 *
 *  - PRIMARY_DOMAIN: the canonical host every secondary domain redirects to.
 *    Defaults to assist.africa.
 *  - SECONDARY_DOMAINS: comma-separated hosts that should 308-permanent-redirect
 *    to the primary (e.g. "assist.ng,www.assist.ng,assist.africa"'s www). Adding
 *    a regional domain later means appending it here + pointing DNS — nothing in
 *    code changes.
 *
 * Redirects preserve the path and query, so a link to /agreements/123 on a
 * secondary domain lands on the same page on the primary one.
 */
const PRIMARY_DOMAIN = (process.env.PRIMARY_DOMAIN || "assist.africa").replace(/^https?:\/\//, "").replace(/\/+$/, "");

const SECONDARY_DOMAINS = (process.env.SECONDARY_DOMAINS || "")
  .split(",")
  .map((host) => host.trim().replace(/^https?:\/\//, "").replace(/\/+$/, ""))
  .filter((host) => host && host !== PRIMARY_DOMAIN);

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return SECONDARY_DOMAINS.map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: `https://${PRIMARY_DOMAIN}/:path*`,
      permanent: true
    }));
  }
};

module.exports = nextConfig;
