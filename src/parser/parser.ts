import { validate, type RawChargeInput } from "../domain/validate";
import { ValidationError } from "../domain/errors";
import type { ChargeRequest } from "../domain/types";
import {
  DEFAULT_RAIL,
  DEFAULT_EXPIRES_IN,
  MAX_INPUT_CHARS,
  LARGE_AMOUNT_CONFIRM_MINOR,
  NAME_MAX_LEN,
  PURPOSE_MAX_LEN,
} from "../domain/constants";
import { exponentOf } from "../domain/currency";
import { detectCurrency, scanAmounts } from "./amount";
import { detectAlias } from "./alias";
import type { ParseResult, ParseFlag, ParseReason } from "./types";

const FORCE_CONFIRM_FLAGS = new Set(["currency_assumed_aed", "amount_large", "amount_bare", "alias_unverified"]);

/**
 * Parser.parse — the ONE entry point (ADR-0006). Rules-first, deterministic, NO LLM.
 * Extraction is span-isolated: an injected second instruction becomes a second
 * amount/alias and trips a REFUSE rather than overwriting a field. The result is
 * always re-validated by the pure `validate()` module.
 */
export function parse(rawInput: string): ParseResult {
  const raw = (rawInput ?? "").normalize("NFC");
  if (raw.trim().length === 0) return refuse({ code: "empty_input", field: "input", message: "empty instruction" });
  if (raw.length > MAX_INPUT_CHARS)
    return refuse({ code: "input_too_long", field: "input", message: `input exceeds ${MAX_INPUT_CHARS} chars` });

  const flags: ParseFlag[] = [];

  // 1. currency (any explicit non-AED is refused; absence defaults to AED, low-confidence)
  const cur = detectCurrency(raw);
  if (cur.refuse) return refuse({ code: cur.refuse, field: "currency", message: "currency not supported" });
  if (cur.assumed) flags.push({ code: "currency_assumed_aed", field: "currency", note: "no currency in text; defaulted to AED" });
  const exponent = exponentOf(cur.currency);

  // 2. alias (opaque handle; anchored; Unicode discipline)
  const al = detectAlias(raw);
  if (al.refuse) return refuse({ code: al.refuse, field: "payee.alias", message: al.refuse });
  for (const f of al.flags) flags.push({ code: f, field: "payee.alias", note: "non-standard characters detected" });

  // 3. amounts over text MINUS the reserved alias span (so alias digits aren't read as money)
  let amountText = raw;
  if (al.span) amountText = raw.slice(0, al.span[0]) + " ".repeat(al.span[1] - al.span[0]) + raw.slice(al.span[1]);
  const amt = scanAmounts(amountText, exponent);
  if (amt.refuse) return refuse({ code: amt.refuse, field: "amountMinor", message: amt.refuse });
  if (amt.tokens.length === 0) return refuse({ code: "amount_missing", field: "amountMinor", message: "no amount found" });
  if (amt.tokens.length > 1) return refuse({ code: "amount_ambiguous", field: "amountMinor", message: "multiple amounts found" });
  const token = amt.tokens[0];
  if (token.minor >= LARGE_AMOUNT_CONFIRM_MINOR) flags.push({ code: "amount_large", field: "amountMinor" });
  if (token.bareInteger && cur.assumed) flags.push({ code: "amount_bare", field: "amountMinor" });

  // 4. name + purpose (free-form, keyword-anchored)
  const name = segmentName(raw, al.alias);
  const purpose = segmentPurpose(raw);

  // 5. build candidate and RE-VALIDATE through the single source of truth
  const candidate: RawChargeInput = {
    amountMinor: token.minor,
    currency: cur.currency,
    payee: { rail: DEFAULT_RAIL, alias: al.alias as string, ...(name ? { name } : {}) },
    ...(purpose ? { purpose } : {}),
    expiresIn: DEFAULT_EXPIRES_IN,
  };
  let charge: ChargeRequest;
  try {
    charge = validate(candidate);
  } catch (e) {
    if (e instanceof ValidationError) return { ok: false, reasons: e.fields.map((f) => ({ code: f.code, field: f.field, message: f.message })) };
    throw e;
  }

  const decision = flags.some((f) => FORCE_CONFIRM_FLAGS.has(f.code)) ? "force_confirm" : "confirm";
  return { ok: true, decision, charge, flags };
}

export const Parser = { parse };

// --- helpers ---
function refuse(...reasons: ParseReason[]): ParseResult {
  return { ok: false, reasons };
}

const NAME_STOP = "(?:for|to|towards|whose|id|vpa|alias|handle|account|acct|note|re)";

function segmentName(raw: string, alias?: string): string | undefined {
  const re = new RegExp(`\\bfrom\\s+(.+?)(?=\\s+${NAME_STOP}\\b|[,]|$)`, "i");
  const m = re.exec(raw);
  if (!m) return undefined;
  let name = m[1].trim();
  if (alias) name = name.split(/\s+/).filter((t) => t.replace(/[.,;:]/g, "") !== alias).join(" ");
  name = name.replace(/[,;:]+$/, "").trim().slice(0, NAME_MAX_LEN);
  return name || undefined;
}

function segmentPurpose(raw: string): string | undefined {
  const m = /\b(?:for|towards|note:?|re:?)\s+(.+?)(?=\s+(?:from|to)\b|$)/i.exec(raw);
  if (!m) return undefined;
  const purpose = m[1].replace(/[.,;:]+$/, "").trim().slice(0, PURPOSE_MAX_LEN);
  return purpose || undefined;
}
