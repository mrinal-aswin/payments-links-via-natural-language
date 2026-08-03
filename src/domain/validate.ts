import type { ChargeRequest, PayeeIdentifier, Rail } from "./types";
import { RAILS } from "./types";
import { ValidationError, type FieldError } from "./errors";
import { railSpec } from "./rail-registry";
import { isKnownCurrency } from "./currency";
import {
  HARD_MAX_MINOR,
  AMOUNT_MINOR_MAX_ABS,
  DEFAULT_EXPIRES_IN,
  NAME_MAX_LEN,
  PURPOSE_MAX_LEN,
  CONTROL_CHARS,
} from "./constants";

/** The loose shape accepted by `validate` — from the parser or an HTTP body. */
export interface RawChargeInput {
  amountMinor: number;
  currency: string;
  payee: { rail: string; alias: string; name?: string };
  purpose?: string;
  expiresIn?: number;
}

function isRail(v: string): v is Rail {
  return (RAILS as readonly string[]).includes(v);
}

/**
 * The ONE pure validation module — the single source of truth for a ChargeRequest.
 * No I/O, no model. Throws `ValidationError(fields[])` on any violation. Imported
 * identically by the create endpoint and by `Parser.parse` (no second schema).
 */
export function validate(input: RawChargeInput): ChargeRequest {
  const errors: FieldError[] = [];

  // --- amount (integer minor units; enforce the shared hard ceiling) ---
  const amount = input.amountMinor;
  if (!Number.isInteger(amount)) {
    errors.push({ field: "amountMinor", code: "amount_malformed", message: "amount must be integer minor units" });
  } else if (amount <= 0) {
    errors.push({ field: "amountMinor", code: "amount_nonpositive", message: "amount must be > 0" });
  } else if (amount > AMOUNT_MINOR_MAX_ABS) {
    errors.push({ field: "amountMinor", code: "amount_malformed", message: "amount overflow" });
  } else if (amount > HARD_MAX_MINOR) {
    errors.push({ field: "amountMinor", code: "amount_exceeds_max", message: `amount exceeds hard ceiling ${HARD_MAX_MINOR}` });
  }

  // --- currency ---
  const currency = String(input.currency ?? "").toUpperCase();
  if (!isKnownCurrency(currency)) {
    errors.push({ field: "currency", code: "currency_not_supported", message: `unsupported currency: ${input.currency}` });
  }

  // --- rail + rail<->currency admissibility ---
  const railStr = input.payee?.rail ?? "";
  const railOk = isRail(railStr);
  if (!railOk) {
    errors.push({ field: "payee.rail", code: "rail_currency_inadmissible", message: `unknown rail: ${railStr}` });
  } else if (isKnownCurrency(currency) && !railSpec(railStr).supportedCurrencies.has(currency)) {
    errors.push({ field: "currency", code: "rail_currency_inadmissible", message: `${currency} is not collectable via ${railStr}` });
  }

  // --- alias (opaque handle; permissive pattern) ---
  const alias = input.payee?.alias ?? "";
  if (!alias) {
    errors.push({ field: "payee.alias", code: "payee_alias_missing", message: "payee alias is required" });
  } else if (railOk && !railSpec(railStr).validateAlias(alias)) {
    errors.push({ field: "payee.alias", code: "payee_alias_invalid", message: "alias fails the permissive pattern" });
  }

  // --- optional name / purpose (control chars stripped, length capped) ---
  let name = input.payee?.name;
  if (name !== undefined) name = name.replace(CONTROL_CHARS, "").trim().slice(0, NAME_MAX_LEN);
  let purpose = input.purpose;
  if (purpose !== undefined) purpose = purpose.replace(CONTROL_CHARS, "").trim().slice(0, PURPOSE_MAX_LEN);

  // --- expiry ---
  const expiresIn = input.expiresIn ?? DEFAULT_EXPIRES_IN;
  if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
    errors.push({ field: "expiresIn", code: "invalid_request", message: "expiresIn must be a positive integer (seconds)" });
  }

  if (errors.length) throw new ValidationError(errors);

  const payee: PayeeIdentifier = { rail: railStr as Rail, alias };
  if (name) payee.name = name;
  const out: ChargeRequest = { amountMinor: amount, currency, payee, expiresIn };
  if (purpose) out.purpose = purpose;
  return out;
}
