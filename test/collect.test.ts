import { describe, it, expect } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/server/app";
import { SqliteStore } from "../src/store/sqlite";
import { MockProvider } from "../src/rail/provider";

function mk(failMode: "none" | "timeout" = "none") {
  const store = new SqliteStore(":memory:");
  const provider = new MockProvider(failMode);
  let t = 1_000_000;
  const app = buildApp({ store, provider, publicBaseUrl: "https://pay.example.com", now: () => t });
  return { store, provider, app };
}

const body = {
  amountMinor: 50000,
  currency: "AED",
  payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
  purpose: "design works",
};

async function create(app: FastifyInstance): Promise<{ id: string; token: string }> {
  const c = await app.inject({ method: "POST", url: "/v1/payment-intents", payload: body });
  const j = c.json();
  return { id: j.id, token: j.link.token };
}
async function termsHashOf(app: FastifyInstance, token: string): Promise<string> {
  const d = await app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` });
  return d.json().terms_hash;
}
const collect = (app: FastifyInstance, token: string, hash: string) =>
  app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/collect`, payload: { confirm_terms_hash: hash } });

describe("collect — exactly-once, poll-first", () => {
  it("returns 202 pending; a retry replays and does NOT re-hit the rail", async () => {
    const { app, provider } = mk();
    const { token } = await create(app);
    const th = await termsHashOf(app, token);
    const a = await collect(app, token, th);
    expect(a.statusCode).toBe(202);
    expect(a.json().status).toBe("collecting");
    expect(a.json().attempt.status).toBe("pending");
    const b = await collect(app, token, th);
    expect(b.statusCode).toBe(202);
    expect(provider.hitCount()).toBe(1); // rail hit EXACTLY once across retries
    await app.close();
  });

  it("rejects a tampered terms hash with 409 terms_changed", async () => {
    const { app } = mk();
    const { token } = await create(app);
    const res = await collect(app, token, "tampered");
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("terms_changed");
    await app.close();
  });

  it("poll-first: never 'paid' before settle; succeeds only after the rail settles", async () => {
    const { app, provider } = mk();
    const { id, token } = await create(app);
    const th = await termsHashOf(app, token);
    await collect(app, token, th);

    const before = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(before.json().status).toBe("collecting");
    expect(before.json().attempt.status).toBe("pending"); // never over-claims

    provider.settleAll("succeeded"); // simulate the rail's async settlement callback
    const after = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(after.json().status).toBe("succeeded");
    expect(after.json().attempt.status).toBe("succeeded");
    await app.close();
  });

  it("rail timeout keeps the attempt pending (never failed, never auto-retried)", async () => {
    const { app, provider } = mk("timeout");
    const { id, token } = await create(app);
    const th = await termsHashOf(app, token);
    const res = await collect(app, token, th);
    expect(res.statusCode).toBe(202);
    expect(res.json().attempt.status).toBe("pending");
    expect(provider.hitCount()).toBe(0);
    const status = await app.inject({ method: "GET", url: `/v1/payment-intents/${id}` });
    expect(status.json().attempt.status).toBe("pending"); // still pending, not failed
    await app.close();
  });
});
