import { describe, it, expect } from "vitest";
import { AuditLog } from "../src/audit/audit";

describe("parse audit — split store, no PII in the ledger", () => {
  it("ledger carries no raw/alias/amount/purpose; PII is encrypted + retrievable; chain intact", () => {
    const audit = new AuditLog();
    audit.recordParse({
      requestId: "req1",
      decision: "confirm",
      reasonCodes: [],
      currency: "AED",
      rawInput: "Collect AED 500 from ranjith to ranjit@upi for design works",
      alias: "ranjit@upi",
      amountMinor: 50000,
      purpose: "design works",
      name: "ranjith",
      at: 1,
    });
    const ledgerStr = JSON.stringify(audit.ledgerEntries());
    expect(ledgerStr).not.toContain("ranjit");
    expect(ledgerStr).not.toContain("design");
    expect(ledgerStr).not.toContain("50000");
    const pii = audit.getPii("req1");
    expect(pii?.alias).toBe("ranjit@upi");
    expect(pii?.amountMinor).toBe(50000);
    expect(audit.verifyChain()).toBe(true);
  });

  it("records even a REFUSE; shred removes PII but keeps the ledger", () => {
    const audit = new AuditLog();
    audit.recordParse({ requestId: "r2", decision: "refuse", reasonCodes: ["amount_ambiguous"], currency: "AED", rawInput: "two amounts", at: 2 });
    expect(audit.ledgerEntries().length).toBe(1);
    audit.recordParse({ requestId: "r3", decision: "confirm", reasonCodes: [], currency: "AED", rawInput: "secret", alias: "a@b", at: 3 });
    audit.shred("r3");
    expect(audit.getPii("r3")).toBe(null);
    expect(audit.ledgerEntries().length).toBe(2);
    expect(audit.verifyChain()).toBe(true);
  });
});
