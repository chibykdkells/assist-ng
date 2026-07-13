import { randomUUID } from "node:crypto";
import { Injectable, Logger } from "@nestjs/common";

export const IDENTITY_PROVIDER_ADAPTER = Symbol("IDENTITY_PROVIDER_ADAPTER");

export type IdentityLookupInput = {
  nin: string;
  bvn: string;
  firstName?: string;
  lastName?: string;
};

export type IdentityLookupResult = {
  verified: boolean;
  provider: string;
  // The provider's lookup reference — NEVER the raw NIN/BVN. Assist stores
  // only this, preserving the "we don't keep sensitive identity numbers"
  // posture the audit trail already advertises.
  reference: string;
  matchedName?: string;
};

/**
 * Seam between Assist's KYC flow and a real identity-verification provider
 * (Mono Lookup). Same discipline as the wallet rails: the app records the
 * derived verification result and the provider's reference, not the raw
 * NIN/BVN.
 */
export interface IdentityProviderAdapter {
  readonly provider: string;
  verifyIdentity(input: IdentityLookupInput): Promise<IdentityLookupResult>;
}

@Injectable()
export class MockIdentityProviderAdapter implements IdentityProviderAdapter {
  readonly provider = "mock";

  async verifyIdentity(input: IdentityLookupInput): Promise<IdentityLookupResult> {
    // Approving KYC on unchecked numbers is harmless in dev/demo but a
    // compliance hole in production — real identity checks require Mono.
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "IDENTITY_PROVIDER=mock cannot verify identities in production. Set IDENTITY_PROVIDER=mono and configure MONO_SECRET_KEY."
      );
    }
    const verified = input.nin.length === 11 && input.bvn.length === 11;
    return { verified, provider: this.provider, reference: `mock-identity-${randomUUID()}` };
  }
}

/**
 * Mono identity lookup (https://docs.mono.co). Uses the NIN lookup endpoint;
 * a successful lookup returning identity data is treated as verified. Fails
 * fast without a secret key rather than silently passing everyone.
 */
@Injectable()
export class MonoIdentityProviderAdapter implements IdentityProviderAdapter {
  readonly provider = "mono";
  private readonly logger = new Logger(MonoIdentityProviderAdapter.name);

  async verifyIdentity(input: IdentityLookupInput): Promise<IdentityLookupResult> {
    const secretKey = process.env.MONO_SECRET_KEY;
    if (!secretKey) {
      throw new Error("MONO_SECRET_KEY must be set to verify identities via Mono.");
    }
    const baseUrl = process.env.MONO_BASE_URL ?? "https://api.withmono.com";

    const response = await fetch(`${baseUrl}/v3/lookup/nin`, {
      method: "POST",
      headers: {
        "mono-sec-key": secretKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ nin: input.nin })
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      this.logger.error(`Mono identity lookup failed (${response.status}): ${detail}`);
      throw new Error("Could not verify your identity right now. Please try again shortly.");
    }

    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      data?: { first_name?: string; last_name?: string };
    };
    const data = payload.data ?? {};
    const matchedName = [data.first_name, data.last_name].filter(Boolean).join(" ") || undefined;

    return {
      verified: Boolean(data.first_name || data.last_name),
      provider: this.provider,
      reference: payload.id ?? `mono-nin-${randomUUID()}`,
      matchedName
    };
  }
}

/** Selects the identity provider from IDENTITY_PROVIDER at boot. */
export function createIdentityProviderAdapter(): IdentityProviderAdapter {
  const provider = (process.env.IDENTITY_PROVIDER ?? "mock").toLowerCase();
  switch (provider) {
    case "mock":
      return new MockIdentityProviderAdapter();
    case "mono":
      return new MonoIdentityProviderAdapter();
    default:
      throw new Error(`Unknown IDENTITY_PROVIDER "${provider}". Supported values: mock, mono.`);
  }
}
