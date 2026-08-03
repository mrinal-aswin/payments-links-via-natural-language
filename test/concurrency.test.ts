import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";

describe("double-charge safety under concurrency", () => {
  it("N concurrent collects with the same terms -> the rail is hit EXACTLY once", async () => {
    const store = new SqliteStore(":memory:");
    const provider = new MockProvider();
    const app = buildApp({ store, provider, publicBaseUrl: "https://pay.example.com" });

    const c = await app.inject({
      method: "POST",
      url: "/v1/payment-intents",
      payload: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" } },
    });
    const token = c.json().link.token;
    const th = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json().terms_hash;

    const N = 20;
    const results = await Promise.all(
      Array.from({ length: N }, () =>
        app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } }),
      ),
    );
    expect(results.every((r) => r.statusCode === 202)).toBe(true);
    expect(provider.hitCount()).toBe(1); // exactly-once despite 20 concurrent collects
    await app.close();
  });

  it("store: the same server-derived idempotency key inserts exactly once", () => {
    const store = new SqliteStore(":memory:");
    const created = store.createIntentWithLink({
      charge: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "a@b" }, expiresIn: 86400 },
      token: "tok",
      managementToken: "m",
      termsHash: "th",
      createdBy: "ip",
      now: 1,
    });
    let inserted = 0;
    for (let i = 0; i < 10; i++) {
      const r = store.insertAttempt({ id: `c${i}`, intentId: created.intent.id, idempotencyKey: "k", requestFingerprint: "f", status: "pending", initiatedAt: 1 });
      if (r.inserted) inserted++;
    }
    expect(inserted).toBe(1);
    store.close();
  });
});
