import { parse } from "./parser";
import { detectCurrency, scanAmounts } from "./amount";
import { detectAlias } from "./alias";
import { validate, type RawChargeInput } from "../domain/validate";
import { ValidationError } from "../domain/errors";
import { exponentOf } from "../domain/currency";
import { DEFAULT_RAIL, DEFAULT_EXPIRES_IN, LARGE_AMOUNT_CONFIRM_MINOR } from "../domain/constants";
import type { ParseResult, ParseFlag } from "./types";
import type { ModelClient } from "./model-client";

/** Only escalate when a REQUIRED field is genuinely absent — never on ambiguity. */
const FILLABLE_GAPS = new Set(["amount_missing", "payee_alias_missing"]);

/**
 * Rules-first with an LLM FALLBACK (ADR-0006 / M2). Deterministic rules run first;
 * the LLM is invoked ONLY on a fillable gap, and its result is ALWAYS re-validated.
 * STRUCTURAL-FIELD-WINS: amount/currency/alias re-extracted from the raw text by the
 * rules win over anything the (possibly injected) model proposes — the model can only
 * FILL a field the rules could not find. The LLM path always force-confirms.
 */
export async function parseWithFallback(input: string, model?: ModelClient): Promise<ParseResult> {
  const rules = parse(input);
  if (rules.ok) return rules; // rules succeeded -> the model is never even called
  if (!model) return rules; // no model configured -> return the rules refusal
  if (!rules.reasons.some((r) => FILLABLE_GAPS.has(r.code))) return rules; // ambiguity is NOT fillable

  const ext = await model.extract({ text: input });
  if (!ext) return rules;

  const raw = input.normalize("NFC");
  const flags: ParseFlag[] = [{ code: "llm_fallback", field: "input", note: `model=${model.id()}` }];

  // currency: rules win; an explicit non-AED still refuses
  const cur = detectCurrency(raw);
  if (cur.refuse) return rules;
  if (cur.assumed) flags.push({ code: "currency_assumed_aed", field: "currency" });
  const currency = cur.currency;

  // alias: rules win; the model may only fill a MISSING alias
  const al = detectAlias(raw);
  const alias = al.alias ?? (ext.alias ? ext.alias.trim() : undefined);
  if (!alias) return rules;

  // amount: rules win; the model may only fill a MISSING amount
  let amountText = raw;
  if (al.span) amountText = raw.slice(0, al.span[0]) + " ".repeat(al.span[1] - al.span[0]) + raw.slice(al.span[1]);
  const amt = scanAmounts(amountText, exponentOf(currency));
  let amountMinor: number | undefined;
  if (!amt.refuse && amt.tokens.length === 1) amountMinor = amt.tokens[0].minor;
  // The model may fill the amount ONLY when the rules found NONE (genuinely missing) and did not
  // refuse. An AMBIGUOUS (>=2 tokens) or MALFORMED (amt.refuse) rules scan must refuse — never be
  // resolved by the model — else "ambiguity is not fillable" / "rules win on amount" is bypassed.
  else if (!amt.refuse && amt.tokens.length === 0 && typeof ext.amountMinor === "number") amountMinor = ext.amountMinor;
  if (amountMinor === undefined) return rules;

  const candidate: RawChargeInput = {
    amountMinor,
    currency,
    payee: { rail: DEFAULT_RAIL, alias, ...(ext.name ? { name: ext.name } : {}) },
    ...(ext.purpose ? { purpose: ext.purpose } : {}),
    expiresIn: DEFAULT_EXPIRES_IN,
  };

  try {
    const charge = validate(candidate);
    if (charge.amountMinor >= LARGE_AMOUNT_CONFIRM_MINOR) flags.push({ code: "amount_large", field: "amountMinor" });
    return { ok: true, decision: "force_confirm", charge, flags }; // LLM path always force-confirms
  } catch (e) {
    if (e instanceof ValidationError) {
      return { ok: false, reasons: e.fields.map((f) => ({ code: f.code, field: f.field, message: f.message })) };
    }
    throw e;
  }
}
