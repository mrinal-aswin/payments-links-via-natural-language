import { describe, it, expect } from "vitest";
import { DatabaseSync } from "../src/store/sqlite-driver";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync } from "node:fs";
import { SqliteStore } from "../src/store/sqlite";
import { csprngToken, managementToken } from "../src/util/ids";
import type { ChargeRequest } from "../src/domain/types";
import type { AttemptRecord } from "../src/store/types";

const charge: ChargeRequest = {
  amountMinor: 50000,
  currency: "AED",
  payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
  purpose: "design works",
  expiresIn: 86400,
};

function createOne(store: SqliteStore, now = 1_000_000) {
  return store.createIntentWithLink({
    charge,
    token: csprngToken(),
    managementToken: managementToken(),
    termsHash: "th_abc",
    createdBy: "127.0.0.1",
    now,
  });
}

describe("SqliteStore — persistence, ledger, state machine", () => {
  it("creates + reads back an intent and link with decrypted fields", () => {
    const store = new SqliteStore(":memory:");
    const { intent, link } = createOne(store);
    expect(intent.amountMinor).toBe(50000);
    expect(intent.payeeAlias).toBe("ranjit@upi");
    expect(intent.payeeName).toBe("Ranjith");
    expect(intent.purpose).toBe("design works");
    expect(intent.status).toBe("created");
    expect(store.resolveByToken(link.token)?.intent.id).toBe(intent.id);
    store.close();
  });

  it("encrypts sensitive fields at rest (ciphertext in the raw column)", () => {
    const path = join(tmpdir(), `plnl-${process.pid}-${Math.floor(performance.now())}.db`);
    const store = new SqliteStore(path);
    const { intent } = createOne(store);
    store.close();
    const raw = new DatabaseSync(path);
    const row = raw.prepare("SELECT payee_value_raw FROM payment_intent WHERE id=?").get(intent.id) as { payee_value_raw: string };
    expect(row.payee_value_raw).not.toContain("ranjit");
    expect(row.payee_value_raw.split(":").length).toBe(3); // iv:tag:ciphertext
    raw.close();
    unlinkSync(path);
  });

  it("ledger UNIQUE(idempotency_key): a duplicate key never double-inserts", () => {
    const store = new SqliteStore(":memory:");
    const { intent } = createOne(store);
    const a: AttemptRecord = { id: "col_1", intentId: intent.id, idempotencyKey: "idem_1", requestFingerprint: "fp", status: "pending", initiatedAt: 1 };
    expect(store.insertAttempt(a).inserted).toBe(true);
    const second = store.insertAttempt({ ...a, id: "col_2" });
    expect(second.inserted).toBe(false);
    expect(second.existing?.id).toBe("col_1");
    store.close();
  });

  it("tryBeginCollect advances exactly once; the second call fails (409-shaped)", () => {
    const store = new SqliteStore(":memory:");
    const { intent } = createOne(store);
    expect(store.tryBeginCollect(intent.id, 1_000_001)).toBe(true);
    expect(store.getIntentById(intent.id)?.status).toBe("collecting");
    expect(store.tryBeginCollect(intent.id, 1_000_002)).toBe(false);
    store.close();
  });

  it("tryBeginCollect refuses an expired intent", () => {
    const store = new SqliteStore(":memory:");
    const { intent } = createOne(store, 1_000_000);
    const afterExpiry = 1_000_000 + 86_400 * 1000 + 1;
    expect(store.tryBeginCollect(intent.id, afterExpiry)).toBe(false);
    store.close();
  });

  it("enforces the state machine on setIntentStatus", () => {
    const store = new SqliteStore(":memory:");
    const { intent } = createOne(store);
    store.tryBeginCollect(intent.id, 1_000_001);
    store.setIntentStatus(intent.id, "succeeded", "mock_ok", 1_000_003);
    expect(store.getIntentById(intent.id)?.status).toBe("succeeded");
    expect(() => store.setIntentStatus(intent.id, "collecting", "x", 1_000_004)).toThrow(/illegal/);
    store.close();
  });

  it("cancel works from created, not from collecting; revoke sets revoked_at", () => {
    const store = new SqliteStore(":memory:");
    const { intent, link } = createOne(store);
    expect(store.cancelIntent(intent.id, 1_000_005)).toBe(true);
    expect(store.getIntentById(intent.id)?.status).toBe("canceled");

    const { intent: i2 } = createOne(store, 2_000_000);
    store.tryBeginCollect(i2.id, 2_000_001);
    expect(store.cancelIntent(i2.id, 2_000_002)).toBe(false);

    expect(store.revokeLink(link.token, 1_000_006)).toBe(true);
    expect(store.resolveByToken(link.token)?.link.revokedAt).toBe(1_000_006);
    store.close();
  });
});
