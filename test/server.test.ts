import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";

function mk() {
  const store = new SqliteStore(":memory:");
  let t = 1_000_000;
  const app = buildApp({ store, provider: new MockProvider(), publicBaseUrl: "https://pay.example.com", now: () => t });
  return { store, app, setNow: (n: number) => (t = n) };
}

const body = {
  amountMinor: 50000,
  currency: "AED",
  payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
  purpose: "design works",
};

describe("HTTP: create + leak-proof resolve + cancel/revoke", () => {
  it("create is anonymous; link carries only the opaque token; returns a management token", async () => {
    const { app } = mk();
    const res = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    expect(res.statusCode).toBe(201);
    const j = res.json();
    expect(j.management_token).toMatch(/^mgmt_/);
    expect(j.link.token).toBeTruthy();
    expect(j.link.url).toContain(j.link.token);
    expect(j.link.url).not.toContain("ranjit"); // no PII in the URL
    await app.close();
  });

  it("Idempotency-Key replays the same result", async () => {
    const { app } = mk();
    const headers = { "idempotency-key": "abc" };
    const a = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers });
    const b = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers });
    expect(a.json().id).toBe(b.json().id);
    await app.close();
  });

  it("rejects an invalid ChargeRequest with 400 + field errors", async () => {
    const { app } = mk();
    const res = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: { ...body, amountMinor: 0 } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe("invalid_request");
    await app.close();
  });

  it("resolve is leak-proof: generic body, correct headers, no PII", async () => {
    const { app } = mk();
    const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    const token = c.json().link.token;
    const res = await app.inject({ method: "GET", url: `/v1/payment-intents/by-link/${token}` });
    expect(res.statusCode).toBe(200);
    expect(res.headers["x-robots-tag"]).toContain("noindex");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.payload).not.toContain("ranjit");
    expect(res.payload).not.toContain("design");
    await app.close();
  });

  it("details gesture (POST) returns masked payee + terms hash", async () => {
    const { app } = mk();
    const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    const token = c.json().link.token;
    const res = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` });
    const j = res.json();
    expect(j.amount_minor).toBe(50000);
    expect(j.payee_alias).not.toBe("ranjit@upi"); // masked
    expect(j.terms_hash).toBeTruthy();
    await app.close();
  });

  it("uniform 404 for unknown and revoked tokens", async () => {
    const { app } = mk();
    const unknown = await app.inject({ method: "GET", url: "/v1/payment-intents/by-link/nope" });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toEqual({ object: "not_found" });

    const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    const id = c.json().id;
    const token = c.json().link.token;
    const mgmt = c.json().management_token;
    await app.inject({ method: "POST", url: `/v1/payment-intents/${id}/revoke-link`, headers: { authorization: `Bearer ${mgmt}` } });
    const afterRevoke = await app.inject({ method: "GET", url: `/v1/payment-intents/by-link/${token}` });
    expect(afterRevoke.statusCode).toBe(404);
    expect(afterRevoke.json()).toEqual({ object: "not_found" });
    await app.close();
  });

  it("cancel requires the management token", async () => {
    const { app } = mk();
    const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
    const id = c.json().id;
    const mgmt = c.json().management_token;
    expect((await app.inject({ method: "POST", url: `/v1/payment-intents/${id}/cancel` })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: `/v1/payment-intents/${id}/cancel`, headers: { authorization: "Bearer wrong" } })).statusCode).toBe(401);
    const ok = await app.inject({ method: "POST", url: `/v1/payment-intents/${id}/cancel`, headers: { authorization: `Bearer ${mgmt}` } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().status).toBe("canceled");
    await app.close();
  });
});
