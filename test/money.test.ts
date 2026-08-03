import { describe, it, expect } from "vitest";
import { Money, formatMinor, parseMoneyString } from "../src/domain/money";
import { exponentOf } from "../src/domain/currency";

describe("Money — integer minor units, data-driven exponent", () => {
  it("parse('AED 500') -> 50000 and format(50000) -> 'AED 500.00'", () => {
    const m = parseMoneyString("AED 500");
    expect(m.amountMinor).toBe(50000);
    expect(m.currency).toBe("AED");
    expect(m.format()).toBe("AED 500.00");
    expect(formatMinor(50000, "AED")).toBe("AED 500.00");
  });

  it("property: format(parse(x)) === x", () => {
    for (const x of ["AED 500.00", "AED 0.05", "AED 1234.50", "AED 1000000.00"]) {
      expect(parseMoneyString(x).format()).toBe(x);
    }
  });

  it("exponent is data, not a hardcoded /100: JPY (0), KWD (3)", () => {
    expect(exponentOf("JPY")).toBe(0);
    expect(exponentOf("KWD")).toBe(3);
    expect(formatMinor(500, "JPY")).toBe("JPY 500"); // no decimals
    expect(formatMinor(1500, "KWD")).toBe("KWD 1.500"); // 3 dp
    expect(parseMoneyString("KWD 1.500").amountMinor).toBe(1500);
    expect(parseMoneyString("JPY 500").amountMinor).toBe(500);
  });

  it("rejects non-integer minor units and excess fractional digits", () => {
    expect(() => new Money(1.5, "AED")).toThrow();
    expect(() => parseMoneyString("AED 5.005")).toThrow(); // exponent 2
    expect(() => new Money(100, "USD")).toThrow(); // unknown currency
  });
});
