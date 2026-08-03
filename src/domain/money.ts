import { exponentOf, isKnownCurrency } from "./currency";

/**
 * Money as integer minor units — never a float, never a hardcoded `/100`.
 * The exponent comes from currency_metadata, so scaling is data-driven.
 */
export class Money {
  readonly amountMinor: number;
  readonly currency: string;

  constructor(amountMinor: number, currency: string) {
    if (!Number.isInteger(amountMinor)) {
      throw new Error("amountMinor must be an integer (minor units)");
    }
    if (!isKnownCurrency(currency)) {
      throw new Error(`unknown currency: ${currency}`);
    }
    this.amountMinor = amountMinor;
    this.currency = currency;
  }

  static of(amountMinor: number, currency: string): Money {
    return new Money(amountMinor, currency);
  }

  /** e.g. "AED 500.00" — major.minor scaled by the currency exponent. */
  format(): string {
    return formatMinor(this.amountMinor, this.currency);
  }
}

/** Format integer minor units as "CUR major.minor" using the data-driven exponent. */
export function formatMinor(amountMinor: number, currency: string): string {
  const exponent = exponentOf(currency);
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(amountMinor);
  if (exponent === 0) return `${currency} ${sign}${abs}`;
  const scale = 10 ** exponent;
  const major = Math.floor(abs / scale);
  const minor = abs % scale;
  return `${currency} ${sign}${major}.${String(minor).padStart(exponent, "0")}`;
}

/**
 * Strict inverse of `formatMinor` for the CANONICAL "CUR 123.45" form.
 * (The tolerant NL amount tokenizer — grouping, k-suffix, `/-` markers — lives in
 * the parser module; this exact parser is what tests + callers round-trip against.)
 */
export function parseMoneyString(input: string): Money {
  const match = /^([A-Za-z]{3})\s+(-?)(\d+)(?:\.(\d+))?$/.exec(input.trim());
  if (!match) throw new Error(`not a canonical money string: ${input}`);
  const currency = match[1].toUpperCase();
  const exponent = exponentOf(currency);
  const sign = match[2] === "-" ? -1 : 1;
  const major = Number(match[3]);
  const fracRaw = match[4] ?? "";
  if (fracRaw.length > exponent) {
    throw new Error(`too many fractional digits for ${currency} (exponent ${exponent})`);
  }
  const fracPadded = exponent === 0 ? 0 : Number((fracRaw + "0".repeat(exponent)).slice(0, exponent) || "0");
  const amountMinor = sign * (major * 10 ** exponent + fracPadded);
  return new Money(amountMinor, currency);
}
