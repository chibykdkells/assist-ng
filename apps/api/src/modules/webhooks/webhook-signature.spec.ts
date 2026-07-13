import { createHmac } from "node:crypto";
import { verifyHmacSignature } from "./webhook-signature";

const secret = "whsec_test_123";

function sign(raw: Buffer): string {
  return createHmac("sha256", secret).update(raw).digest("hex");
}

describe("verifyHmacSignature", () => {
  it("accepts a correct signature over the raw bytes", () => {
    const raw = Buffer.from(JSON.stringify({ event: "deposit", amount: 5000 }));
    expect(verifyHmacSignature(raw, sign(raw), secret)).toBe(true);
  });

  it("is case-insensitive on the provided hex", () => {
    const raw = Buffer.from("payload");
    expect(verifyHmacSignature(raw, sign(raw).toUpperCase(), secret)).toBe(true);
  });

  it("rejects a signature computed over different bytes (tamper)", () => {
    const raw = Buffer.from(JSON.stringify({ amount: 5000 }));
    const tampered = Buffer.from(JSON.stringify({ amount: 500000 }));
    expect(verifyHmacSignature(tampered, sign(raw), secret)).toBe(false);
  });

  it("rejects a signature made with a different secret", () => {
    const raw = Buffer.from("payload");
    const wrong = createHmac("sha256", "other-secret").update(raw).digest("hex");
    expect(verifyHmacSignature(raw, wrong, secret)).toBe(false);
  });

  it("rejects when signature or secret is missing", () => {
    const raw = Buffer.from("payload");
    expect(verifyHmacSignature(raw, undefined, secret)).toBe(false);
    expect(verifyHmacSignature(raw, sign(raw), "")).toBe(false);
  });
});
