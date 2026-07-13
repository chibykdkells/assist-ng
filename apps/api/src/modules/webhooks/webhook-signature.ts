import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies an HMAC-SHA256 webhook signature over the raw request bytes.
 * Constant-time comparison avoids leaking validity through timing. The exact
 * header name and encoding are provider-specific (confirm against each
 * provider's docs); the scheme — HMAC-SHA256(rawBody, secret) as hex — is the
 * common default for both Fintapay and Mono.
 */
export function verifyHmacSignature(rawBody: Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature || !secret) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const provided = signature.trim().toLowerCase();
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  // timingSafeEqual throws on length mismatch — guard first, but still do a
  // dummy compare so mismatched lengths don't return faster than a real one.
  if (expectedBuf.length !== providedBuf.length) {
    timingSafeEqual(expectedBuf, expectedBuf);
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}
