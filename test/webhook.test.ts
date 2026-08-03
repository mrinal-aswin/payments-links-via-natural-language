import { describe, it, expect } from "vitest";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { SandboxProvider } from "../src/rail/sandbox-provider";
import { signWebhook } from "../src/rail/webhook";

const SECRET = "rail-secret";
const body = { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" } };

function mk() {
  const store = new SqliteStore(":memory:");
  const provider = new SandboxProvider();
  let t = 1_700_000_000_000;
  const app = buildApp({ store, provider, publicBaseUrl: "https://x", railWebhookSecret: SECRET, now: () => t });
  return { store, app, now: () => t };
}

async function collectOne(app: ReturnType<typeof mk>["app"], store: ReturnType<typeof mk>["store"]) {
  const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
  const id = c.json().id;
  const token = c.json().link.token;
  const th = (await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json().terms_hash;
  await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: th } });
  return { id, ref: store.getLatestAttempt(id)!.providerRef! };
}

describe("signed rail webhook + reconciliation (ADR-0009)", () => {
  it("a valid signed webhook reconciles the intent to succeeded", async () => {
    const { app, store, now } = mk();
    const { id, ref } = await collectOne(app, store);
    const ts = now();
    const res = await app.inject({
      method: "POST",
      url: "/webhooks/rail",
      payload: { provider_ref: ref, status: "succeeded", ts },
      headers: { "x-signature": signWebhook(SECRET, ref, "succeeded", ts) },
    });
    expect(res.statusCode).toBe(200);
    const status = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(status.json().status).toBe("succeeded");
    await app.close();
  });

  it("rejects a bad signature (401) and a stale timestamp (400)", async () => {
    const { app, store, now } = mk();
    const { ref } = await collectOne(app, store);
    const ts = now();
    const bad = await app.inject({ method: "POST", url: "/webhooks/rail", payload: { provider_ref: ref, status: "succeeded", ts }, headers: { "x-signature": "deadbeef" } });
    expect(bad.statusCode).toBe(401);
    const staleTs = ts - 10 * 60 * 1000;
    const stale = await app.inject({ method: "POST", url: "/webhooks/rail", payload: { provider_ref: ref, status: "succeeded", ts: staleTs }, headers: { "x-signature": signWebhook(SECRET, ref, "succeeded", staleTs) } });
    expect(stale.statusCode).toBe(400);
    await app.close();
  });

  it("a replayed webhook is an idempotent no-op", async () => {
    const { app, store, now } = mk();
    const { ref } = await collectOne(app, store);
    const ts = now();
    const sig = signWebhook(SECRET, ref, "succeeded", ts);
    await app.inject({ method: "POST", url: "/webhooks/rail", payload: { provider_ref: ref, status: "succeeded", ts }, headers: { "x-signature": sig } });
    const replay = await app.inject({ method: "POST", url: "/webhooks/rail", payload: { provider_ref: ref, status: "succeeded", ts }, headers: { "x-signature": sig } });
    expect(replay.json().object).toBe("already_resolved");
    await app.close();
  });
});
