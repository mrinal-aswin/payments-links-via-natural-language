import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";
import type { Deps } from "../src/server/app";

const body = { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" } };

async function setup(auditBeforeCollect: Deps["auditBeforeCollect"]) {
  const store = new SqliteStore(":memory:");
  const provider = new MockProvider();
  const app = buildApp({ store, provider, publicBaseUrl: "https://x", auditBeforeCollect });
  const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
  const id = c.json().id;
  const token = c.json().link.token;
  const th = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json().terms_hash;
  return { app, provider, token, th, id };
}

describe("audit-before-collect (M3)", () => {
  it("records the audit BEFORE dispatch on the happy path", async () => {
    const seen: string[] = [];
    const { app, provider, token, th } = await setup((rec) => seen.push(rec.intentId));
    const res = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } });
    expect(res.statusCode).toBe(202);
    expect(seen.length).toBe(1);
    expect(provider.hitCount()).toBe(1);
    await app.close();
  });

  it("a failed audit write BLOCKS the collect (never dispatches an unaudited collect)", async () => {
    const { app, provider, token, th, id } = await setup(() => {
      throw new Error("audit down");
    });
    const res = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } });
    expect(res.statusCode).toBe(503);
    expect(provider.hitCount()).toBe(0); // never reached the rail
    const status = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(status.json().attempt.status).toBe("failed");
    await app.close();
  });
});
