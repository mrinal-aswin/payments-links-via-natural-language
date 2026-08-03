import { DatabaseSync, type Database } from "./sqlite-driver";
import type {
  Store,
  IntentRecord,
  LinkRecord,
  AttemptRecord,
  AttemptStatus,
  CreateIntentInput,
} from "./types";
import type { IntentStatus, Rail } from "../domain/types";
import { encryptField, decryptField, blindIndex } from "../util/crypto";
import { newId } from "../util/ids";
import { railSpec } from "../domain/rail-registry";
import { assertTransition } from "../domain/state-machine";

const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE payment_intent (
        id                TEXT PRIMARY KEY,
        merchant_id       TEXT NOT NULL DEFAULT 'anonymous',
        amount_minor      INTEGER NOT NULL CHECK (amount_minor > 0),
        currency          TEXT NOT NULL,
        payee_rail        TEXT NOT NULL,
        payee_value_norm  TEXT NOT NULL,   -- encrypted at rest
        payee_value_raw   TEXT NOT NULL,   -- encrypted at rest
        payee_name        TEXT,            -- encrypted at rest
        purpose           TEXT,            -- encrypted at rest
        payee_blind_index TEXT NOT NULL,   -- HMAC(rail|value_norm) for lookup w/o plaintext
        status            TEXT NOT NULL DEFAULT 'created',
        terms_hash        TEXT NOT NULL,
        schema_version    INTEGER NOT NULL DEFAULT 1,
        expires_at        INTEGER NOT NULL,
        created_by        TEXT NOT NULL,
        created_at        INTEGER NOT NULL
      );
      CREATE TABLE payment_link (
        token            TEXT PRIMARY KEY,
        intent_id        TEXT NOT NULL REFERENCES payment_intent(id),
        management_token TEXT NOT NULL UNIQUE,
        max_uses         INTEGER NOT NULL DEFAULT 1,
        uses             INTEGER NOT NULL DEFAULT 0,
        expires_at       INTEGER NOT NULL,
        revoked_at       INTEGER
      );
      CREATE TABLE collection_attempt (
        id                  TEXT PRIMARY KEY,
        intent_id           TEXT NOT NULL REFERENCES payment_intent(id),
        idempotency_key     TEXT NOT NULL UNIQUE,   -- THE double-collect guard
        request_fingerprint TEXT NOT NULL,
        provider_ref        TEXT,
        status              TEXT NOT NULL DEFAULT 'pending',
        response_snapshot   TEXT,
        initiated_at        INTEGER NOT NULL,
        resolved_at         INTEGER
      );
      CREATE TABLE state_transition (
        id          TEXT PRIMARY KEY,
        intent_id   TEXT NOT NULL REFERENCES payment_intent(id),
        from_status TEXT NOT NULL,
        to_status   TEXT NOT NULL,
        reason_code TEXT NOT NULL,
        at          INTEGER NOT NULL
      );
      CREATE INDEX idx_intent_blind ON payment_intent(payee_rail, payee_blind_index);
      CREATE INDEX idx_intent_status_exp ON payment_intent(status, expires_at);
      CREATE INDEX idx_attempt_intent ON collection_attempt(intent_id);
    `,
  },
];

/** Decrypt a field, but tolerate a shredded tombstone (post-DPDP-erasure) gracefully. */
function safeDecrypt(v: string): string {
  return v.split(":").length === 3 ? decryptField(v) : v;
}

interface IntentRow {
  id: string; merchant_id: string; amount_minor: number; currency: string;
  payee_rail: string; payee_value_raw: string; payee_name: string | null;
  purpose: string | null; status: string; terms_hash: string;
  schema_version: number; expires_at: number; created_by: string; created_at: number;
}
interface LinkRow {
  token: string; intent_id: string; management_token: string;
  max_uses: number; uses: number; expires_at: number; revoked_at: number | null;
}
interface AttemptRow {
  id: string; intent_id: string; idempotency_key: string; request_fingerprint: string;
  provider_ref: string | null; status: string; response_snapshot: string | null;
  initiated_at: number; resolved_at: number | null;
}

export class SqliteStore implements Store {
  private db: Database;

  constructor(path = ":memory:") {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.migrate();
  }

  private migrate(): void {
    this.db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)");
    const row = this.db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null };
    const current = row?.v ?? 0;
    for (const m of MIGRATIONS) {
      if (m.version > current) {
        this.db.exec(m.sql);
        this.db.prepare("INSERT INTO schema_migrations(version, applied_at) VALUES (?, ?)").run(m.version, current + 1);
      }
    }
  }

  createIntentWithLink(input: CreateIntentInput): { intent: IntentRecord; link: LinkRecord } {
    const { charge, now } = input;
    const id = newId("pi");
    const spec = railSpec(charge.payee.rail);
    const valueNorm = spec.normalizeAlias(charge.payee.alias);
    const blind = blindIndex(`${charge.payee.rail}|${valueNorm}`);

    this.db.prepare(
      `INSERT INTO payment_intent
       (id, merchant_id, amount_minor, currency, payee_rail, payee_value_norm, payee_value_raw,
        payee_name, purpose, payee_blind_index, status, terms_hash, schema_version, expires_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?, 1, ?, ?, ?)`,
    ).run(
      id,
      input.merchantId ?? "anonymous",
      charge.amountMinor,
      charge.currency,
      charge.payee.rail,
      encryptField(valueNorm),
      encryptField(charge.payee.alias),
      charge.payee.name ? encryptField(charge.payee.name) : null,
      charge.purpose ? encryptField(charge.purpose) : null,
      blind,
      input.termsHash,
      now + charge.expiresIn * 1000,
      input.createdBy,
      now,
    );

    this.db.prepare(
      `INSERT INTO payment_link (token, intent_id, management_token, max_uses, uses, expires_at)
       VALUES (?, ?, ?, 1, 0, ?)`,
    ).run(input.token, id, input.managementToken, now + charge.expiresIn * 1000);

    this.insertTransition(id, "new", "created", "created", now);

    const intent = this.getIntentById(id);
    const link = this.getLink(input.token);
    if (!intent || !link) throw new Error("failed to read back created intent/link");
    return { intent, link };
  }

  getIntentById(id: string): IntentRecord | null {
    const row = this.db.prepare("SELECT * FROM payment_intent WHERE id = ?").get(id) as IntentRow | undefined;
    return row ? this.mapIntent(row) : null;
  }

  private getLink(token: string): LinkRecord | null {
    const row = this.db.prepare("SELECT * FROM payment_link WHERE token = ?").get(token) as LinkRow | undefined;
    return row ? this.mapLink(row) : null;
  }

  getLinkByIntentId(intentId: string): LinkRecord | null {
    const row = this.db.prepare("SELECT * FROM payment_link WHERE intent_id = ?").get(intentId) as LinkRow | undefined;
    return row ? this.mapLink(row) : null;
  }

  private mapLink(row: LinkRow): LinkRecord {
    return {
      token: row.token,
      intentId: row.intent_id,
      managementToken: row.management_token,
      maxUses: row.max_uses,
      uses: row.uses,
      expiresAt: row.expires_at,
      revokedAt: row.revoked_at ?? undefined,
    };
  }

  resolveByToken(token: string): { intent: IntentRecord; link: LinkRecord } | null {
    const link = this.getLink(token);
    if (!link) return null;
    const intent = this.getIntentById(link.intentId);
    if (!intent) return null;
    return { intent, link };
  }

  markLinkOpened(intentId: string, now: number): void {
    const prior = this.statusOf(intentId);
    const res = this.db
      .prepare("UPDATE payment_intent SET status='link_opened' WHERE id=? AND status='created'")
      .run(intentId);
    if (Number(res.changes) === 1 && prior) this.insertTransition(intentId, prior, "link_opened", "link_opened", now);
  }

  tryBeginCollect(intentId: string, now: number): boolean {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const prior = this.statusOf(intentId);
      const res = this.db
        .prepare("UPDATE payment_intent SET status='collecting' WHERE id=? AND status IN ('created','link_opened') AND ? < expires_at")
        .run(intentId, now);
      if (Number(res.changes) !== 1) {
        this.db.exec("ROLLBACK");
        return false;
      }
      this.insertTransition(intentId, prior ?? "created", "collecting", "collect_begin", now);
      this.db.exec("COMMIT");
      return true;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  insertAttempt(a: AttemptRecord): { inserted: boolean; existing: AttemptRecord | null } {
    try {
      this.db.prepare(
        `INSERT INTO collection_attempt
         (id, intent_id, idempotency_key, request_fingerprint, provider_ref, status, response_snapshot, initiated_at, resolved_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        a.id, a.intentId, a.idempotencyKey, a.requestFingerprint,
        a.providerRef ?? null, a.status, a.responseSnapshot ?? null, a.initiatedAt, a.resolvedAt ?? null,
      );
      return { inserted: true, existing: null };
    } catch (e) {
      if (String(e).includes("UNIQUE")) return { inserted: false, existing: this.getAttemptByKey(a.idempotencyKey) };
      throw e;
    }
  }

  getAttemptByKey(key: string): AttemptRecord | null {
    const row = this.db.prepare("SELECT * FROM collection_attempt WHERE idempotency_key = ?").get(key) as AttemptRow | undefined;
    return row ? this.mapAttempt(row) : null;
  }

  getAttemptByProviderRef(providerRef: string): AttemptRecord | null {
    const row = this.db
      .prepare("SELECT * FROM collection_attempt WHERE provider_ref = ? ORDER BY initiated_at DESC LIMIT 1")
      .get(providerRef) as AttemptRow | undefined;
    return row ? this.mapAttempt(row) : null;
  }

  getLatestAttempt(intentId: string): AttemptRecord | null {
    const row = this.db
      .prepare("SELECT * FROM collection_attempt WHERE intent_id = ? ORDER BY initiated_at DESC, id DESC LIMIT 1")
      .get(intentId) as AttemptRow | undefined;
    return row ? this.mapAttempt(row) : null;
  }

  updateAttempt(
    id: string,
    patch: { status: AttemptStatus; providerRef?: string; responseSnapshot?: string; resolvedAt?: number },
  ): void {
    this.db.prepare(
      "UPDATE collection_attempt SET status=?, provider_ref=COALESCE(?, provider_ref), response_snapshot=COALESCE(?, response_snapshot), resolved_at=COALESCE(?, resolved_at) WHERE id=?",
    ).run(patch.status, patch.providerRef ?? null, patch.responseSnapshot ?? null, patch.resolvedAt ?? null, id);
  }

  setIntentStatus(intentId: string, to: IntentStatus, reason: string, now: number): void {
    const from = this.statusOf(intentId);
    if (!from) throw new Error(`intent not found: ${intentId}`);
    assertTransition(from, to);
    this.db.prepare("UPDATE payment_intent SET status=? WHERE id=?").run(to, intentId);
    this.insertTransition(intentId, from, to, reason, now);
  }

  cancelIntent(intentId: string, now: number): boolean {
    const prior = this.statusOf(intentId);
    const res = this.db
      .prepare("UPDATE payment_intent SET status='canceled' WHERE id=? AND status IN ('created','link_opened')")
      .run(intentId);
    if (Number(res.changes) !== 1) return false;
    this.insertTransition(intentId, prior ?? "created", "canceled", "canceled", now);
    return true;
  }

  revokeLink(token: string, now: number): boolean {
    const res = this.db.prepare("UPDATE payment_link SET revoked_at=? WHERE token=? AND revoked_at IS NULL").run(now, token);
    return Number(res.changes) === 1;
  }

  recordTransition(intentId: string, from: IntentStatus, to: IntentStatus, reason: string, now: number): void {
    this.insertTransition(intentId, from, to, reason, now);
  }

  purgeExpired(cutoff: number): number {
    const ids = (this.db.prepare("SELECT id FROM payment_intent WHERE expires_at < ?").all(cutoff) as { id: string }[]).map((r) => r.id);
    if (ids.length === 0) return 0;
    this.db.exec("BEGIN");
    try {
      const del = (sql: string) => {
        const stmt = this.db.prepare(sql);
        for (const id of ids) stmt.run(id);
      };
      del("DELETE FROM state_transition WHERE intent_id = ?");
      del("DELETE FROM collection_attempt WHERE intent_id = ?");
      del("DELETE FROM payment_link WHERE intent_id = ?");
      del("DELETE FROM payment_intent WHERE id = ?");
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return ids.length;
  }

  shredIntentPii(intentId: string): void {
    this.db
      .prepare("UPDATE payment_intent SET payee_value_raw='[shredded]', payee_value_norm='[shredded]', payee_name=NULL, purpose=NULL WHERE id=?")
      .run(intentId);
  }

  close(): void {
    this.db.close();
  }

  // --- helpers ---
  private statusOf(intentId: string): IntentStatus | null {
    const row = this.db.prepare("SELECT status FROM payment_intent WHERE id=?").get(intentId) as { status: IntentStatus } | undefined;
    return row?.status ?? null;
  }

  private insertTransition(intentId: string, from: string, to: string, reason: string, now: number): void {
    this.db.prepare(
      "INSERT INTO state_transition (id, intent_id, from_status, to_status, reason_code, at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(newId("st"), intentId, from, to, reason, now);
  }

  private mapIntent(row: IntentRow): IntentRecord {
    const rec: IntentRecord = {
      id: row.id,
      merchantId: row.merchant_id,
      amountMinor: row.amount_minor,
      currency: row.currency,
      payeeRail: row.payee_rail as Rail,
      payeeAlias: safeDecrypt(row.payee_value_raw),
      status: row.status as IntentStatus,
      termsHash: row.terms_hash,
      schemaVersion: row.schema_version,
      expiresAt: row.expires_at,
      createdBy: row.created_by,
      createdAt: row.created_at,
    };
    if (row.payee_name) rec.payeeName = safeDecrypt(row.payee_name);
    if (row.purpose) rec.purpose = safeDecrypt(row.purpose);
    return rec;
  }

  private mapAttempt(row: AttemptRow): AttemptRecord {
    const rec: AttemptRecord = {
      id: row.id,
      intentId: row.intent_id,
      idempotencyKey: row.idempotency_key,
      requestFingerprint: row.request_fingerprint,
      status: row.status as AttemptStatus,
      initiatedAt: row.initiated_at,
    };
    if (row.provider_ref) rec.providerRef = row.provider_ref;
    if (row.response_snapshot) rec.responseSnapshot = row.response_snapshot;
    if (row.resolved_at != null) rec.resolvedAt = row.resolved_at;
    return rec;
  }
}
