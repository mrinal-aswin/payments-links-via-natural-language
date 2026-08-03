import { createHash } from "node:crypto";
import type { ChargeRequest } from "../domain/types";
import { formatMinor } from "../domain/money";
import { railSpec } from "../domain/rail-registry";
import type { ParseSuccess } from "./types";

/**
 * The mandatory confirm gate (ADR-0006). No parsed request auto-creates. Two hashes:
 *  - confirm_binding_hash: WIDE (amount, currency, rail, value_norm, name, purpose,
 *    expiry) — computed at confirm, re-checked at create; drift => terms_changed.
 *    CLI-enforced in the MVP.
 *  - terms_hash: NARROW (amount, currency, rail, value_norm) — the payer-side hash
 *    that binds the economically load-bearing fields, over the SAME normalized bytes.
 */
function valueNorm(charge: ChargeRequest): string {
  return railSpec(charge.payee.rail).normalizeAlias(charge.payee.alias);
}

export function confirmBindingHash(charge: ChargeRequest): string {
  const canonical = JSON.stringify({
    a: charge.amountMinor,
    c: charge.currency,
    r: charge.payee.rail,
    v: valueNorm(charge),
    n: charge.payee.name ?? "",
    p: charge.purpose ?? "",
    e: charge.expiresIn,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function termsHash(charge: ChargeRequest): string {
  const canonical = JSON.stringify({
    a: charge.amountMinor,
    c: charge.currency,
    r: charge.payee.rail,
    v: valueNorm(charge),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

/** Anti-drift re-check at create: what is being created must equal what the human confirmed. */
export function assertConfirmed(charge: ChargeRequest, confirmedHash: string): void {
  if (confirmBindingHash(charge) !== confirmedHash) {
    throw new Error("terms_changed: the confirmed terms do not match the request being created");
  }
}

/** Human-readable confirmation surface for the CLI. Low-confidence/defaulted fields are forced on screen. */
export function renderConfirmation(result: ParseSuccess): string {
  const c = result.charge;
  const lines = [
    "Confirm this collect request:",
    `  Amount : ${formatMinor(c.amountMinor, c.currency)}`,
    `  Payee  : ${c.payee.alias}${c.payee.name ? ` (${c.payee.name})` : ""}`,
    `  Purpose: ${c.purpose ?? "(none)"}`,
    `  Expires: in ${c.expiresIn}s`,
  ];
  if (result.flags.length) {
    lines.push("  Please review (defaulted / low-confidence):");
    for (const f of result.flags) lines.push(`    - ${f.code} [${f.field}]${f.note ? `: ${f.note}` : ""}`);
  }
  if (result.decision === "force_confirm") lines.push("  ** interactive confirmation required (--yes is blocked) **");
  return lines.join("\n");
}
