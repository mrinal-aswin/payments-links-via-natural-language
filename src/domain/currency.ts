/**
 * currency_metadata — the single source of truth for minor-unit scaling.
 * The exponent is DATA, not a hardcoded `/100`: JPY (0) and KWD (3) are correct
 * for free and prove the point. The MVP transacts AED only (ADR-0002).
 */
export interface CurrencyMeta {
  currency: string;
  exponent: number;
  symbol: string;
}

export const CURRENCY_METADATA: Record<string, CurrencyMeta> = {
  AED: { currency: "AED", exponent: 2, symbol: "AED" },
  JPY: { currency: "JPY", exponent: 0, symbol: "JPY" },
  KWD: { currency: "KWD", exponent: 3, symbol: "KWD" },
};

export function isKnownCurrency(currency: string): boolean {
  return Object.prototype.hasOwnProperty.call(CURRENCY_METADATA, currency);
}

export function exponentOf(currency: string): number {
  const meta = CURRENCY_METADATA[currency];
  if (!meta) throw new Error(`unknown currency: ${currency}`);
  return meta.exponent;
}
