import type { FastifyInstance } from "fastify";
import { Parser } from "../parser/parser";
import { renderConfirmation, confirmBindingHash, assertConfirmed } from "../parser/confirm";
import { formatMinor } from "../domain/money";
import type { MockProvider } from "../rail/provider";

export interface FlowDeps {
  app: FastifyInstance;
  provider: MockProvider;
  publicBaseUrl: string;
}

export interface CreateResult {
  lines: string[];
  token?: string;
  id?: string;
  managementToken?: string;
}

/**
 * NL -> parse -> confirm gate -> (only with confirm) create. Dry-run by default:
 * prints the parsed request + confirmation surface and mints NOTHING. `--confirm`
 * is the human confirmation; the confirm_binding_hash is re-checked before create.
 */
export async function runCreate(nl: string, opts: { confirm: boolean }, deps: FlowDeps): Promise<CreateResult> {
  const lines: string[] = [];
  const parsed = Parser.parse(nl);
  if (!parsed.ok) {
    lines.push("PARSE REFUSED:");
    for (const r of parsed.reasons) lines.push(`  - ${r.code} [${r.field}]: ${r.message}`);
    return { lines };
  }
  lines.push(renderConfirmation(parsed));
  const hash = confirmBindingHash(parsed.charge);

  if (!opts.confirm) {
    lines.push(`  built link would be: ${deps.publicBaseUrl}/i/<token>`);
    lines.push("DRY-RUN: nothing created. Re-run with --confirm to mint the link.");
    return { lines };
  }

  assertConfirmed(parsed.charge, hash); // anti-drift: what we create == what was confirmed
  const res = await deps.app.inject({
    method: "POST",
    url: "/v1/payment-intents",
    payload: {
      amountMinor: parsed.charge.amountMinor,
      currency: parsed.charge.currency,
      payee: parsed.charge.payee,
      purpose: parsed.charge.purpose,
      expiresIn: parsed.charge.expiresIn,
    },
  });
  const j = res.json();
  lines.push(`CREATED intent ${j.id}`);
  lines.push(`  link  : ${j.link.url}`);
  lines.push(`  manage: ${j.management_token} (one-time; keep secret to cancel/revoke)`);
  return { lines, token: j.link.token, id: j.id, managementToken: j.management_token };
}

/** Payer side: review the (masked) details, then trigger the exactly-once collect. */
export async function runCollect(token: string, deps: FlowDeps): Promise<string[]> {
  const lines: string[] = [];
  const details = (await deps.app.inject({ method: "POST", url: `/v1/payment-intents/by-link/${token}/details` })).json();
  if (details.object === "not_found") return ["link not found / expired / revoked"];
  lines.push(`Payer reviews: ${formatMinor(details.amount_minor, details.currency)} to ${details.payee_alias} for ${details.purpose ?? "(none)"}`);
  const res = await deps.app.inject({
    method: "POST",
    url: `/v1/payment-intents/by-link/${token}/collect`,
    payload: { confirm_terms_hash: details.terms_hash },
  });
  lines.push(`COLLECT -> ${res.statusCode} (attempt ${res.json().attempt?.status ?? res.json().error})`);
  return lines;
}

export async function runStatus(id: string, deps: FlowDeps): Promise<string[]> {
  const j = (await deps.app.inject({ method: "GET", url: `/v1/payment-intents/${id}` })).json();
  return [`STATUS ${id}: ${j.status} (attempt ${j.attempt?.status ?? "-"})`];
}

/** End-to-end showcase in one process (so the mock rail's settle state persists). */
export async function runDemo(nl: string, deps: FlowDeps): Promise<string[]> {
  const lines: string[] = ["=== DEMO: natural language -> collect link -> collect (mock rail) ==="];
  const created = await runCreate(nl, { confirm: true }, deps);
  lines.push(...created.lines);
  if (!created.token || !created.id) return lines;
  lines.push(...(await runCollect(created.token, deps)));
  deps.provider.settleAll("succeeded"); // simulate the rail's async settlement callback
  lines.push("(rail settled)");
  lines.push(...(await runStatus(created.id, deps)));
  return lines;
}
