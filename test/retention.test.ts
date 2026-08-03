import { describe, it, expect } from "vitest";
import { SqliteStore } from "../src/store/sqlite";
import type { ChargeRequest } from "../src/domain/types";

const charge: ChargeRequest = { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" }, purpose: "design works", expiresIn: 86400 };
function create(store: SqliteStore, now: number) {
  return store.createIntentWithLink({ charge, token: `tok${now}`, managementToken: `m${now}`, termsHash: "th", createdBy: "ip", now });
}

describe("retention purge + DPDP crypto-shred (M3)", () => {
  it("purgeExpired removes intents past the retention cutoff, keeps the rest", () => {
    const store = new SqliteStore(":memory:");
    const a = create(store, 1000); // expires_at = 1000 + 86400*1000
    const b = create(store, 5_000_000_000); // far-future expiry
    const cutoff = 1000 + 86_400 * 1000 + 1;
    expect(store.purgeExpired(cutoff)).toBe(1);
    expect(store.getIntentById(a.intent.id)).toBe(null);
    expect(store.getIntentById(b.intent.id)).not.toBe(null);
    store.close();
  });

  it("shredIntentPii erases PII but keeps the non-PII economic fields", () => {
    const store = new SqliteStore(":memory:");
    const { intent } = create(store, 1000);
    store.shredIntentPii(intent.id);
    const after = store.getIntentById(intent.id)!;
    expect(after.payeeAlias).toBe("[shredded]");
    expect(after.payeeName).toBeUndefined();
    expect(after.purpose).toBeUndefined();
    expect(after.amountMinor).toBe(50000); // ledger-relevant fields intact
    expect(after.status).toBe("created");
    store.close();
  });
});
