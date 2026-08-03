import { describe, it, expect } from "vitest";
import { validate } from "../src/domain/validate";
import { ValidationError } from "../src/domain/errors";
import { HARD_MAX_MINOR } from "../src/domain/constants";

const base = {
  amountMinor: 50000,
  currency: "AED",
  payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
  purpose: "design works",
};

function codeOf(fn: () => unknown): string {
  try {
    fn();
    throw new Error("expected validate() to throw");
  } catch (e) {
    if (e instanceof ValidationError) return e.fields[0].code;
    throw e;
  }
}

describe("validate() — single source of truth for ChargeRequest", () => {
  it("accepts a valid input and returns a typed ChargeRequest", () => {
    const cr = validate({ ...base });
    expect(cr.amountMinor).toBe(50000);
    expect(cr.currency).toBe("AED");
    expect(cr.payee).toEqual({ rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" });
    expect(cr.purpose).toBe("design works");
    expect(cr.expiresIn).toBe(86400);
  });

  it("rejects non-positive amount", () => {
    expect(codeOf(() => validate({ ...base, amountMinor: 0 }))).toBe("amount_nonpositive");
  });

  it("rejects amount above the hard ceiling", () => {
    expect(codeOf(() => validate({ ...base, amountMinor: HARD_MAX_MINOR + 1 }))).toBe("amount_exceeds_max");
  });

  it("rejects a currency inadmissible for the rail (JPY over GENERIC_AED)", () => {
    expect(codeOf(() => validate({ ...base, currency: "JPY" }))).toBe("rail_currency_inadmissible");
  });

  it("rejects an unsupported currency (USD)", () => {
    expect(codeOf(() => validate({ ...base, currency: "USD" }))).toBe("currency_not_supported");
  });

  it("rejects bad and missing aliases", () => {
    expect(codeOf(() => validate({ ...base, payee: { ...base.payee, alias: "a b" } }))).toBe("payee_alias_invalid");
    expect(codeOf(() => validate({ ...base, payee: { ...base.payee, alias: "a@@b" } }))).toBe("payee_alias_invalid");
    expect(codeOf(() => validate({ ...base, payee: { ...base.payee, alias: "" } }))).toBe("payee_alias_missing");
  });

  it("strips control chars from name/purpose", () => {
    const NUL = String.fromCharCode(0);
    const BEL = String.fromCharCode(7);
    const cr = validate({
      ...base,
      purpose: `rent${NUL} drop`,
      payee: { ...base.payee, name: `Ran${BEL}jith` },
    });
    expect(cr.purpose).toBe("rent drop");
    expect(cr.payee.name).toBe("Ranjith");
  });
});
