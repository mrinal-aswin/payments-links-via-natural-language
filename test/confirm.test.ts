import { describe, it, expect } from "vitest";
import { confirmBindingHash, assertConfirmed, termsHash } from "../src/parser/confirm";
import type { ChargeRequest } from "../src/domain/types";

const charge: ChargeRequest = {
  amountMinor: 50000,
  currency: "AED",
  payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
  purpose: "design works",
  expiresIn: 86400,
};

describe("confirm gate — anti-drift binding", () => {
  it("confirm_binding_hash is stable and detects drift on any bound field", () => {
    const h = confirmBindingHash(charge);
    expect(confirmBindingHash(charge)).toBe(h);
    expect(() => assertConfirmed(charge, h)).not.toThrow();
    expect(() => assertConfirmed({ ...charge, amountMinor: 99999 }, h)).toThrow(/terms_changed/);
    expect(() => assertConfirmed({ ...charge, payee: { ...charge.payee, alias: "attacker@evil" } }, h)).toThrow(/terms_changed/);
  });

  it("terms_hash (payer-side) is narrow: name/purpose changes do NOT change it", () => {
    const base = termsHash(charge);
    expect(termsHash({ ...charge, payee: { ...charge.payee, name: "Someone Else" } })).toBe(base);
    expect(termsHash({ ...charge, purpose: "different" })).toBe(base);
    expect(termsHash({ ...charge, amountMinor: 60000 })).not.toBe(base);
  });

  it("terms_hash binds over normalized alias bytes (case-insensitive)", () => {
    expect(termsHash({ ...charge, payee: { ...charge.payee, alias: "RANJIT@UPI" } })).toBe(termsHash(charge));
  });
});
