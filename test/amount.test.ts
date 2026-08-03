import { describe, it, expect } from "vitest";
import { scanAmounts, detectCurrency } from "../src/parser/amount";
import { exponentOf } from "../src/domain/currency";

const AED = exponentOf("AED"); // 2

function amt(s: string): number[] | string {
  const r = scanAmounts(s, AED);
  return r.refuse ?? r.tokens.map((t) => t.minor);
}

describe("amount tokenizer — golden matrix (exact fils)", () => {
  it("normalizes every documented format", () => {
    expect(amt("AED 500")).toEqual([50000]);
    expect(amt("Dhs 500")).toEqual([50000]);
    expect(amt("500 AED")).toEqual([50000]);
    expect(amt("1,500")).toEqual([150000]);
    expect(amt("1,50,000")).toEqual([15000000]); // Indian grouping
    expect(amt("1.5k")).toEqual([150000]);
    expect(amt("1500/-")).toEqual([150000]);
    expect(amt("500.50")).toEqual([50050]);
    expect(amt("500")).toEqual([50000]); // bare
  });

  it("refuses malformed / over-precise amounts", () => {
    expect(amt("500.505")).toBe("amount_precision"); // > 2 dp for AED
    expect(amt("500,50")).toBe("amount_malformed"); // European decimal is NOT read as 500.50
    expect(amt("1,5,00")).toBe("amount_malformed"); // bad grouping
  });
});

describe("currency detection", () => {
  it("keyword present / absent / non-AED", () => {
    expect(detectCurrency("AED 500").assumed).toBe(false);
    expect(detectCurrency("collect 500").assumed).toBe(true);
    expect(detectCurrency("$500").refuse).toBe("currency_not_supported");
    expect(detectCurrency("collect USD 500").refuse).toBe("currency_not_supported");
    expect(detectCurrency("collect 500 rupees").refuse).toBe("currency_not_supported");
  });
});
