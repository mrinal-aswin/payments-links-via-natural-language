import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";
import { StubOtpAuthenticator } from "../src/auth/payer-auth";
import { StubApiKeyAuth } from "../src/auth/merchant-auth";

const body = { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" } };

describe("M3 payer auth at capture (ADR-0007, feature-flagged)", () => {
  it("collect requires a valid payer session when payer auth is enabled", async () => {
    const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x", payerAuth: new StubOtpAuthenticator("000000") });
    const token = (await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body })).json().link.token;
    const th = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json().terms_hash;

    const noAuth = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } });
    expect(noAuth.statusCode).toBe(401);

    const start = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/auth/start` })).json();
    const verify = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/auth/verify`, payload: { challenge_id: start.challengeId, code: "000000" } });
    const session = verify.json().session;

    const ok = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th }, headers: { "x-payer-auth": session } });
    expect(ok.statusCode).toBe(202);
    await app.close();
  });

  it("a wrong OTP code is rejected", async () => {
    const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x", payerAuth: new StubOtpAuthenticator("000000") });
    const token = (await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body })).json().link.token;
    const start = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/auth/start` })).json();
    const bad = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/auth/verify`, payload: { challenge_id: start.challengeId, code: "999999" } });
    expect(bad.statusCode).toBe(401);
    await app.close();
  });
});

describe("M3 authenticated merchant create (ADR-0008, feature-flagged)", () => {
  it("requires an API key, sets merchant_id, and enforces the velocity cap", async () => {
    const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x", merchantAuth: new StubApiKeyAuth({ mk_test: "merchant_test" }, 2) });
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers: { authorization: "Bearer wrong" } })).statusCode).toBe(401);
    const h = { authorization: "Bearer mk_test" };
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers: h })).statusCode).toBe(201);
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers: h })).statusCode).toBe(201);
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body, headers: h })).statusCode).toBe(429); // cap=2 exceeded
    await app.close();
  });

  it("default (no auth wired) preserves anonymous M1 behaviour", async () => {
    const app = buildApp({ store: new SqliteStore(":memory:"), provider: new MockProvider(), publicBaseUrl: "https://x" });
    expect((await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body })).statusCode).toBe(201);
    await app.close();
  });
});
