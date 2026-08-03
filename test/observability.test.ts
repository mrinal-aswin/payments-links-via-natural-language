import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";
import { CircuitBreakerProvider } from "../src/rail/circuit-breaker";
import { Metrics } from "../src/obs/metrics";

const body = { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" } };

describe("observability (M3)", () => {
  it("/healthz is ok and /metrics reflects the collect counter", async () => {
    const metrics = new Metrics();
    const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x", metrics });
    expect((await app.inject({ method: "GET", url: "/healthz" })).json().status).toBe("ok");
    const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    const token = c.json().link.token;
    const th = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json().terms_hash;
    await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } });
    expect((await app.inject({ method: "GET", url: "/metrics" })).json().collect_dispatched).toBe(1);
    await app.close();
  });

  it("circuit breaker trips open after the failure threshold and short-circuits", async () => {
    let t = 0;
    const breaker = new CircuitBreakerProvider(new MockProvider("timeout"), 3, 30_000, () => t);
    for (let i = 0; i < 3; i++) {
      await breaker.collect({ intentId: "i", amountMinor: 1, currency: "AED", rail: "GENERIC_AED", idempotencyKey: `k${i}` }).catch(() => {});
    }
    expect(breaker.state()).toBe("open");
    await expect(
      breaker.collect({ intentId: "i", amountMinor: 1, currency: "AED", rail: "GENERIC_AED", idempotencyKey: "k9" }),
    ).rejects.toThrow(/circuit_open/);
  });
});
