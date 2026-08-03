/**
 * Authenticated merchant create + per-merchant velocity caps (ADR-0008), behind a port.
 * The practice build ships a STUB API-key authenticator; a real build swaps in the real
 * key store + KYC risk tiers.
 */
export interface MerchantAuthenticator {
  authenticate(apiKey: string): string | null; // -> merchant_id, or null
  allow(merchantId: string): boolean; // velocity cap: false once the cap is exceeded
}

export class StubApiKeyAuth implements MerchantAuthenticator {
  private counts = new Map<string, number>();

  constructor(
    private keys: Record<string, string> = { mk_test: "merchant_test" },
    private cap = 5,
  ) {}

  authenticate(apiKey: string): string | null {
    return this.keys[apiKey] ?? null;
  }

  allow(merchantId: string): boolean {
    const n = (this.counts.get(merchantId) ?? 0) + 1;
    this.counts.set(merchantId, n);
    return n <= this.cap;
  }
}
