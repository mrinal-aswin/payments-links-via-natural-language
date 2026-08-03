import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import type { Store } from "../store/types";
import type { IntentStatus } from "../domain/types";
import { validate, type RawChargeInput } from "../domain/validate";
import { ValidationError } from "../domain/errors";
import { createHash } from "node:crypto";
import { termsHash } from "../parser/confirm";
import { parseWithFallback } from "../parser/fallback";
import type { ModelClient } from "../parser/model-client";
import { csprngToken, managementToken, newId } from "../util/ids";
import { TERMINAL_STATUSES } from "../domain/types";
import type { Provider } from "../rail/provider";
import type { PayerAuthenticator } from "../auth/payer-auth";
import type { MerchantAuthenticator } from "../auth/merchant-auth";
import { verifyWebhook } from "../rail/webhook";

export interface Deps {
  store: Store;
  publicBaseUrl: string;
  provider: Provider;
  now?: () => number;
  payerAuth?: PayerAuthenticator; // ADR-0007; when set, :collect requires payer auth
  merchantAuth?: MerchantAuthenticator; // ADR-0008; when set, create requires merchant auth
  railWebhookSecret?: string; // ADR-0009; when set, mounts the signed settlement webhook
  auditBeforeCollect?: (rec: { intentId: string; idempotencyKey: string; amountMinor: number; currency: string; at: number }) => void;
  metrics?: import("../obs/metrics").Metrics; // observability counters (M3)
  model?: ModelClient; // ADR-0011; when set, /parse escalates to the LLM on a fillable gap
}

/**
 * The HTTP surface (spec/04). Custom-method actions are expressed as sub-path
 * segments (`/:id/cancel`) for Fastify-native routing. Create is anonymous; the
 * link carries only the opaque token; resolve is leak-proof with a uniform 404.
 */
export function buildApp(deps: Deps): FastifyInstance {
  const app = Fastify({ logger: false });
  const now = () => (deps.now ? deps.now() : Date.now());
  const createReplay = new Map<string, unknown>(); // Idempotency-Key -> stored response

  function leakProofHeaders(reply: import("fastify").FastifyReply): void {
    reply
      .header("X-Robots-Tag", "noindex, nofollow")
      .header("Referrer-Policy", "no-referrer")
      .header("Cache-Control", "no-store");
  }

  function unresolvable(r: { intent: { status: IntentStatus }; link: { revokedAt?: number; expiresAt: number } } | null, ts: number): boolean {
    if (!r) return true;
    if (r.link.revokedAt !== undefined) return true;
    if (r.link.expiresAt < ts) return true;
    return r.intent.status === "canceled" || r.intent.status === "expired";
  }

  // 0) Parse an NL instruction (for the web client). Rules-first; escalates to the LLM
  //    ONLY on a fillable gap when a model is wired (ADR-0011). With no model this is the
  //    pure, side-effect-free rules parse; with a model it may call the provider.
  app.post("/parse", async (req) => {
    const text = (req.body as { text?: string } | undefined)?.text ?? "";
    return parseWithFallback(text, deps.model);
  });

  // 1) Create payment intent — ANONYMOUS (no Authorization)
  app.post("/v1/payment-intents", async (req, reply) => {
    const idem = req.headers["idempotency-key"];
    if (typeof idem === "string" && createReplay.has(idem)) {
      reply.code(201);
      return createReplay.get(idem);
    }
    let charge;
    try {
      charge = validate(req.body as RawChargeInput);
    } catch (e) {
      if (e instanceof ValidationError) {
        reply.code(400);
        return { error: "invalid_request", fields: e.fields };
      }
      throw e;
    }
    // Authenticated create (ADR-0008) — only when merchantAuth is wired; else anonymous
    let merchantId = "anonymous";
    if (deps.merchantAuth) {
      const key = bearer(req);
      const m = key ? deps.merchantAuth.authenticate(key) : null;
      if (!m) {
        reply.code(401);
        return { error: "unauthorized" };
      }
      if (!deps.merchantAuth.allow(m)) {
        reply.code(429);
        return { error: "rate_limited" };
      }
      merchantId = m;
    }
    const token = csprngToken();
    const mgmt = managementToken();
    const ts = now();
    const { intent, link } = deps.store.createIntentWithLink({
      charge,
      token,
      managementToken: mgmt,
      termsHash: termsHash(charge),
      createdBy: req.ip || "anon",
      now: ts,
      merchantId,
    });
    const resp = {
      id: intent.id,
      object: "payment_intent",
      status: intent.status,
      amount_minor: intent.amountMinor,
      currency: intent.currency,
      schema_version: intent.schemaVersion,
      management_token: mgmt,
      link: {
        url: `${deps.publicBaseUrl}/i/${token}`,
        token,
        expires_at: new Date(link.expiresAt).toISOString(),
      },
    };
    if (typeof idem === "string") createReplay.set(idem, resp);
    reply.code(201);
    return resp;
  });

  // 2) Resolve link — leak-proof, read-only, uniform 404
  app.get("/v1/payment-intents/by-link/:token", async (req, reply) => {
    const { token } = req.params as { token: string };
    leakProofHeaders(reply);
    const ts = now();
    const r = deps.store.resolveByToken(token);
    if (unresolvable(r, ts)) {
      reply.code(404);
      return { object: "not_found" };
    }
    deps.store.markLinkOpened(r!.intent.id, ts);
    reply.code(200);
    return { object: "payment_request", token, status: "active" }; // NO alias/amount/purpose
  });

  // 2b) Explicit gesture (POST) to load sensitive fields for the payer to review
  app.post("/v1/payment-intents/by-link/:token/details", async (req, reply) => {
    const { token } = req.params as { token: string };
    reply.header("Cache-Control", "no-store");
    const ts = now();
    const r = deps.store.resolveByToken(token);
    if (unresolvable(r, ts)) {
      reply.code(404);
      return { object: "not_found" };
    }
    const { intent } = r!;
    return {
      amount_minor: intent.amountMinor,
      currency: intent.currency,
      payee_alias: maskAlias(intent.payeeAlias),
      payee_name: intent.payeeName ?? null,
      purpose: intent.purpose ?? null,
      terms_hash: intent.termsHash,
    };
  });

  // 5) Cancel (pre-collect) — management token
  app.post("/v1/payment-intents/:id/cancel", async (req, reply) => {
    const { id } = req.params as { id: string };
    const link = deps.store.getLinkByIntentId(id);
    if (!link || bearer(req) !== link.managementToken) {
      reply.code(401);
      return { error: "unauthorized" };
    }
    if (!deps.store.cancelIntent(id, now())) {
      reply.code(409);
      return { error: "already_collected" };
    }
    return { id, status: "canceled" };
  });

  // 5b) Revoke link — management token
  app.post("/v1/payment-intents/:id/revoke-link", async (req, reply) => {
    const { id } = req.params as { id: string };
    const link = deps.store.getLinkByIntentId(id);
    if (!link || bearer(req) !== link.managementToken) {
      reply.code(401);
      return { error: "unauthorized" };
    }
    deps.store.revokeLink(link.token, now());
    return { id, status: "revoked" };
  });

  // 3a) Payer auth (ADR-0007) — feature-flagged; only mounted behaviour when payerAuth is wired
  app.post("/v1/payment-intents/by-link/:token/auth/start", async (req, reply) => {
    const { token } = req.params as { token: string };
    if (!deps.payerAuth) {
      reply.code(404);
      return { object: "not_found" };
    }
    const r = deps.store.resolveByToken(token);
    if (unresolvable(r, now())) {
      reply.code(404);
      return { object: "not_found" };
    }
    return deps.payerAuth.start(token);
  });
  app.post("/v1/payment-intents/by-link/:token/auth/verify", async (req, reply) => {
    if (!deps.payerAuth) {
      reply.code(404);
      return { object: "not_found" };
    }
    const body = req.body as { challenge_id?: string; code?: string } | undefined;
    const out = body?.challenge_id && body?.code ? deps.payerAuth.verify(body.challenge_id, body.code) : null;
    if (!out) {
      reply.code(401);
      return { error: "unauthorized" };
    }
    return { session: out.session };
  });

  // 3) Trigger collect — payer, EXACTLY-ONCE, async request-to-pay
  app.post("/v1/payment-intents/by-link/:token/collect", async (req, reply) => {
    const { token } = req.params as { token: string };
    const providedHash = (req.body as { confirm_terms_hash?: unknown } | undefined)?.confirm_terms_hash;
    const ts = now();
    const r = deps.store.resolveByToken(token);
    if (unresolvable(r, ts)) {
      reply.code(404);
      return { object: "not_found" };
    }
    const { intent } = r!;
    if (typeof providedHash !== "string") {
      reply.code(400);
      return { error: "invalid_request", message: "confirm_terms_hash required" };
    }
    if (providedHash !== intent.termsHash) {
      deps.metrics?.inc("collect_declined");
      reply.code(409);
      return { error: "terms_changed" };
    }
    // Payer authentication at capture (ADR-0007) — only when enabled
    if (deps.payerAuth) {
      const session = req.headers["x-payer-auth"];
      if (typeof session !== "string" || !deps.payerAuth.verifySession(session, token)) {
        reply.code(401);
        return { error: "unauthorized" };
      }
    }

    // Server-DERIVED idempotency key (client keys ignored). Layer 1: replay store.
    const idemKey = deriveIdemKey(token, intent.termsHash);
    const existing = deps.store.getAttemptByKey(idemKey);
    if (existing) {
      reply.code(202);
      return JSON.parse(existing.responseSnapshot ?? "{}"); // replay; rail not re-hit
    }

    const attempt = {
      id: newId("col"),
      intentId: intent.id,
      idempotencyKey: idemKey,
      requestFingerprint: idemKey,
      status: "pending" as const,
      initiatedAt: ts,
    };
    const ins = deps.store.insertAttempt(attempt);
    if (!ins.inserted) {
      reply.code(202);
      return JSON.parse(ins.existing?.responseSnapshot ?? "{}"); // concurrent duplicate -> replay
    }

    // Layer 2: atomic conditional transition. Zero rows advanced -> not collectable.
    if (!deps.store.tryBeginCollect(intent.id, ts)) {
      deps.store.updateAttempt(attempt.id, { status: "failed", resolvedAt: ts });
      reply.code(409);
      return { error: "already_collected" };
    }

    // Audit-before-side-effect (M3): the audit record is written BEFORE dispatch. A failed
    // audit write BLOCKS the collect — it never silently allows an unaudited collect.
    if (deps.auditBeforeCollect) {
      try {
        deps.auditBeforeCollect({ intentId: intent.id, idempotencyKey: idemKey, amountMinor: intent.amountMinor, currency: intent.currency, at: ts });
      } catch {
        deps.store.updateAttempt(attempt.id, { status: "failed", resolvedAt: ts });
        reply.code(503);
        return { error: "audit_unavailable" };
      }
    }

    deps.metrics?.inc("collect_dispatched");
    const snapshot = { id: intent.id, object: "payment_intent", status: "collecting", attempt: { id: attempt.id, status: "pending" } };
    try {
      const prov = await deps.provider.collect({
        intentId: intent.id,
        amountMinor: intent.amountMinor,
        currency: intent.currency,
        rail: intent.payeeRail,
        idempotencyKey: idemKey,
      });
      deps.store.updateAttempt(attempt.id, { status: "pending", providerRef: prov.providerRef, responseSnapshot: JSON.stringify(snapshot) });
    } catch {
      // rail timeout -> stays pending, NEVER failed, NEVER auto-retried
      deps.store.updateAttempt(attempt.id, { status: "pending", responseSnapshot: JSON.stringify(snapshot) });
    }
    reply.code(202);
    return snapshot;
  });

  // 4) Status — POLL-FIRST; reconciles against the provider; never over-claims "paid"
  app.get("/v1/payment-intents/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const intent = deps.store.getIntentById(id);
    if (!intent) {
      reply.code(404);
      return { object: "not_found" };
    }
    const attempt = deps.store.getLatestAttempt(id);
    if (attempt && attempt.status === "pending" && attempt.providerRef) {
      const s = deps.provider.status(attempt.providerRef);
      if (s !== "pending") {
        deps.store.updateAttempt(attempt.id, { status: s, resolvedAt: now() });
        if (intent.status === "collecting") {
          deps.store.setIntentStatus(id, s === "succeeded" ? "succeeded" : "failed", `rail_${s}`, now());
        }
      }
    }
    const fresh = deps.store.getIntentById(id)!;
    const a = deps.store.getLatestAttempt(id);
    return { id, object: "payment_intent", status: fresh.status, attempt: a ? { id: a.id, status: a.status } : null };
  });

  // 6) Rail settlement webhook (ADR-0009) — HMAC-signed, replay-safe reconciliation
  app.post("/webhooks/rail", async (req, reply) => {
    if (!deps.railWebhookSecret) {
      reply.code(404);
      return { object: "not_found" };
    }
    const body = req.body as { provider_ref?: string; status?: string; ts?: number } | undefined;
    const sig = req.headers["x-signature"];
    if (!body?.provider_ref || (body.status !== "succeeded" && body.status !== "failed") || typeof body.ts !== "number" || typeof sig !== "string") {
      reply.code(400);
      return { error: "invalid_request" };
    }
    const v = verifyWebhook(deps.railWebhookSecret, body.provider_ref, body.status, body.ts, sig, now());
    if (!v.ok) {
      reply.code(v.reason === "bad_signature" ? 401 : 400);
      return { error: v.reason };
    }
    const attempt = deps.store.getAttemptByProviderRef(body.provider_ref);
    if (!attempt) {
      reply.code(404);
      return { object: "not_found" };
    }
    if (attempt.status !== "pending") return { object: "already_resolved" }; // idempotent replay
    deps.store.updateAttempt(attempt.id, { status: body.status, resolvedAt: now() });
    const intent = deps.store.getIntentById(attempt.intentId);
    if (intent && intent.status === "collecting") {
      deps.store.setIntentStatus(attempt.intentId, body.status === "succeeded" ? "succeeded" : "failed", `webhook_${body.status}`, now());
    }
    return { object: "reconciled", status: body.status };
  });

  // Observability (M3) — liveness/readiness + metrics snapshot
  app.get("/healthz", async () => ({ status: "ok" }));
  app.get("/readyz", async () => ({ status: "ready" }));
  app.get("/metrics", async () => ({
    ...(deps.metrics?.snapshot() ?? {}),
    // Observability for the LLM fallback: whether a model is WIRED (a recognized key env var was
    // picked up), which one, and the last SANITIZED call failure (null if healthy/none). Never the
    // key. `enabled:false` => no key seen; `enabled:true` + a lastError => the call itself failed.
    model: deps.model
      ? { enabled: true, id: deps.model.id(), lastError: deps.model.lastError?.() ?? null }
      : { enabled: false },
  }));

  return app;
}

function deriveIdemKey(token: string, thash: string): string {
  return createHash("sha256").update(`${token}|${thash}`).digest("hex");
}

function bearer(req: FastifyRequest): string | null {
  const h = req.headers["authorization"];
  if (typeof h !== "string") return null;
  const m = /^Bearer\s+(.+)$/.exec(h);
  return m ? m[1] : null;
}

function maskAlias(alias: string): string {
  if (alias.length <= 5) return "***";
  return `${alias.slice(0, 2)}***${alias.slice(-3)}`;
}

export { TERMINAL_STATUSES };
