import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";

/**
 * The M1 walking-skeleton gate: the full vertical slice in one flow, proving the
 * mechanism-level safety bar holds together — leak-proof resolve, exactly-once
 * collect under CONCURRENT retries, and poll-first status that never over-claims.
 */
describe("walking skeleton — end-to-end vertical slice (M1 gate)", () => {
  it("create -> leak-proof resolve -> details -> exactly-once collect -> settle -> succeeded", async () => {
    const store = new SqliteStore(":memory:");
    const provider = new MockProvider();
    const app = buildApp({ store, provider, publicBaseUrl: "https://pay.example.com" });

    const created = await app.inject({
      method: "POST",
      url: "/v1/payment-intents",
      payload: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" }, purpose: "design works" },
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id;
    const token = created.json().link.token;
    expect(created.json().link.url).not.toContain("ranjit"); // opaque link, no PII

    const page = await app.inject({ method: "GET", url: `/v1/payment-intents/by-link/${token}` });
    expect(page.headers["cache-control"]).toBe("no-store");
    expect(page.headers["referrer-policy"]).toBe("no-referrer");
    expect(page.payload).not.toContain("ranjit"); // leak-proof

    const details = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json();
    expect(details.amount_minor).toBe(50000);
    const th = details.terms_hash;

    // two CONCURRENT collects with the same terms -> the rail is hit EXACTLY once
    const [a, b] = await Promise.all([
      app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } }),
      app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } }),
    ]);
    expect(a.statusCode).toBe(202);
    expect(b.statusCode).toBe(202);
    expect(provider.hitCount()).toBe(1);

    const mid = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(mid.json().status).toBe("collecting"); // poll-first: not "paid" yet

    provider.settleAll("succeeded");
    const done = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(done.json().status).toBe("succeeded");
    expect(done.json().attempt.status).toBe("succeeded");

    await app.close();
  });
});
