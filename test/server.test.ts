import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";
import { StubModelClient } from "../src/parser/model-client";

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

describe("HTTP: /parse — rules-first with optional LLM escalation (ADR-0011)", () => {
  it("with a model wired, a fillable-gap instruction escalates over the wire and force-confirms", async () => {
    const store = new SqliteStore(":memory:");
    const model = new StubModelClient({ alias: "ranjit@upi" }); // fills the genuinely-missing alias
    const app = buildApp({ store, provider: new MockProvider(), publicBaseUrl: "https://pay.example.com", model });
    const res = await app.inject({ method: "POST", url: "/parse", payload: { text: "collect AED 500 from ranjith" } });
    const j = res.json();
    expect(j.ok).toBe(true);
    expect(j.decision).toBe("force_confirm"); // LLM path always force-confirms
    expect(j.charge.amountMinor).toBe(50000); // rules amount wins over the wire
    expect(j.flags.map((f: { code: string }) => f.code)).toContain("llm_fallback");
    expect(model.callCount()).toBe(1); // proves deps.model actually reached parseWithFallback
    await app.close();
  });

  it("with NO model wired, the same instruction returns the rules refusal (no escalation)", async () => {
    const store = new SqliteStore(":memory:");
    const app = buildApp({ store, provider: new MockProvider(), publicBaseUrl: "https://pay.example.com" });
    const res = await app.inject({ method: "POST", url: "/parse", payload: { text: "collect AED 500 from ranjith" } });
    expect(res.json().ok).toBe(false); // rules-only: alias missing -> refuse
    await app.close();
  });
});

describe("HTTP: /metrics exposes LLM model status (deploy observability)", () => {
  it("reports the wired model id (never the key)", async () => {
    const store = new SqliteStore(":memory:");
    const app = buildApp({ store, provider: new MockProvider(), publicBaseUrl: "https://pay.example.com", model: new StubModelClient(null, "gemini:gemini-2.5-flash") });
    const j = (await app.inject({ method: "GET", url: "/metrics" })).json();
    expect(j.model).toEqual({ enabled: true, id: "gemini:gemini-2.5-flash", lastError: null });
    await app.close();
  });

  it("reports disabled when no model is wired", async () => {
    const store = new SqliteStore(":memory:");
    const app = buildApp({ store, provider: new MockProvider(), publicBaseUrl: "https://pay.example.com" });
    const j = (await app.inject({ method: "GET", url: "/metrics" })).json();
    expect(j.model).toEqual({ enabled: false });
    await app.close();
  });
});
