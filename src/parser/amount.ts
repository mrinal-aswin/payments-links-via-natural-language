/**
 * Deterministic amount + currency tokenizer (ADR-0006). Exact integer minor units
 * (fils), no floats surviving into the result. COMMA IS ALWAYS A GROUP SEPARATOR,
 * never a decimal — so European "500,50" is malformed, not silently 500.50.
 */

const AED_WORDS = /\b(?:aed|dhs|dh|dirham|dirhams)\b/i;
const NON_AED =
  /(\$|₹|€|£|\busd\b|\binr\b|\brs\.?\b|\beur\b|\bgbp\b|\bsar\b|\bqar\b|\bkwd\b|\briyals?\b|\brupees?\b|\bdollars?\b|\beuros?\b|\bpounds?\b)/i;

export interface CurrencyScan {
  currency: string;
  assumed: boolean;
  refuse?: "currency_not_supported";
}

/** Detect the currency for an instruction. Any explicit non-AED currency is refused. */
export function detectCurrency(text: string): CurrencyScan {
  if (NON_AED.test(text)) return { currency: "AED", assumed: false, refuse: "currency_not_supported" };
  if (AED_WORDS.test(text)) return { currency: "AED", assumed: false };
  return { currency: "AED", assumed: true }; // defaulted, low-confidence
}

export interface AmountToken {
  minor: number;
  raw: string;
  grouped: boolean;
  hasK: boolean;
  bareInteger: boolean;
}

export interface AmountScan {
  tokens: AmountToken[];
  refuse?: "amount_malformed" | "amount_precision";
}

const NUMERIC = /(\d[\d,]*(?:\.\d+)?)(\s*[kK])?(\s*\/[-=]?)?/g;

/** Find every amount-looking token in `text` and normalize each to minor units. */
export function scanAmounts(text: string, exponent: number): AmountScan {
  const tokens: AmountToken[] = [];
  const re = new RegExp(NUMERIC);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].trim() === "") { re.lastIndex++; continue; }
    const core = m[1];
    const hasK = !!m[2];
    const parsed = parseCore(core, hasK, exponent);
    if (parsed.err) return { tokens, refuse: parsed.err };
    tokens.push({
      minor: parsed.minor,
      raw: m[0].trim(),
      grouped: core.includes(","),
      hasK,
      bareInteger: !core.includes(",") && !core.includes(".") && !hasK,
    });
  }
  return { tokens };
}

function parseCore(
  core: string,
  hasK: boolean,
  exponent: number,
): { minor: number; err?: undefined } | { minor?: undefined; err: "amount_malformed" | "amount_precision" } {
  if (hasK) {
    if (core.includes(",")) return { err: "amount_malformed" }; // k disallows grouping
    const val = Number(core);
    if (!Number.isFinite(val)) return { err: "amount_malformed" };
    const minorExact = val * 1000 * 10 ** exponent;
    const minor = Math.round(minorExact);
    if (Math.abs(minorExact - minor) > 1e-6) return { err: "amount_precision" };
    return { minor };
  }

  const dot = core.indexOf(".");
  const intPart = dot === -1 ? core : core.slice(0, dot);
  const fracPart = dot === -1 ? "" : core.slice(dot + 1);

  if (intPart.includes(",")) {
    const groups = intPart.split(",");
    const first = groups[0];
    const rest = groups.slice(1);
    if (!/^\d{1,3}$/.test(first)) return { err: "amount_malformed" };
    for (let i = 0; i < rest.length; i++) {
      const last = i === rest.length - 1;
      if (last ? !/^\d{3}$/.test(rest[i]) : !/^\d{2,3}$/.test(rest[i])) return { err: "amount_malformed" };
    }
  } else if (!/^\d+$/.test(intPart)) {
    return { err: "amount_malformed" };
  }

  if (fracPart.length > exponent) return { err: "amount_precision" };

  const major = Number(intPart.replace(/,/g, ""));
  const fracPadded = exponent === 0 ? 0 : Number((fracPart + "0".repeat(exponent)).slice(0, exponent) || "0");
  return { minor: major * 10 ** exponent + fracPadded };
}
