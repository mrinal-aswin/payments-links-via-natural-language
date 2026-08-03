# Blueprint — Data Model (implementation view)

The **conceptual** model (entities, fields, invariants, state machine) lives in
[spec/06-domain-model.md](../spec/06-domain-model.md). This file is the
implementation-level sketch: DDL shape, indexes, and the constraints that carry
the correctness guarantees. DDL is illustrative (SQLite/Postgres, via Drizzle).

## Tables + the constraints that matter

```sql
CREATE TABLE payment_intent (
  id                TEXT PRIMARY KEY,            -- pi_...
  merchant_id       TEXT NOT NULL DEFAULT 'anonymous',  -- tenancy seam; anonymous create in MVP
  amount_minor      BIGINT NOT NULL CHECK (amount_minor > 0),  -- integer minor units (fils)
  currency          CHAR(3) NOT NULL,            -- ISO-4217 ('AED' in MVP); scale from currency_metadata
  payee_rail        TEXT NOT NULL,               -- 'GENERIC_AED' at MVP
  payee_value_norm  BLOB NOT NULL,               -- ENCRYPTED at rest
  payee_value_raw   BLOB NOT NULL,               -- ENCRYPTED at rest
  payee_name        BLOB,                        -- ENCRYPTED at rest
  purpose           BLOB,                        -- ENCRYPTED at rest
  status            TEXT NOT NULL DEFAULT 'created',
  terms_hash        TEXT NOT NULL,               -- hash of {amount_minor,currency,payee}
  schema_version    INTEGER NOT NULL DEFAULT 1,
  expires_at        TIMESTAMP NOT NULL,
  created_by        TEXT NOT NULL,
  created_at        TIMESTAMP NOT NULL
);

CREATE TABLE payment_link (
  token             TEXT PRIMARY KEY,            -- >=128-bit CSPRNG, URL-safe
  intent_id         TEXT NOT NULL REFERENCES payment_intent(id),
  management_token  TEXT NOT NULL UNIQUE,        -- one-time; anonymous creator's revoke credential (ADR-0003)
  max_uses          INTEGER NOT NULL DEFAULT 1,  -- single-use default (ADR-0005)
  uses              INTEGER NOT NULL DEFAULT 0,
  expires_at        TIMESTAMP NOT NULL,          -- 24h default TTL, creator-overridable
  revoked_at        TIMESTAMP                    -- revocation => resolve returns uniform 404
);

CREATE TABLE collection_attempt (
  id                   TEXT PRIMARY KEY,         -- col_...
  intent_id            TEXT NOT NULL REFERENCES payment_intent(id),
  idempotency_key      TEXT NOT NULL UNIQUE,     -- server-derived; THIS constraint blocks double-collect
  request_fingerprint  TEXT NOT NULL,            -- canonical-param hash
  provider_ref         TEXT,
  status               TEXT NOT NULL DEFAULT 'pending',  -- pending|succeeded|failed
  response_snapshot    JSON,
  initiated_at         TIMESTAMP NOT NULL,
  resolved_at          TIMESTAMP
);

CREATE TABLE state_transition (             -- append-only; seed of a future event stream
  id          TEXT PRIMARY KEY,
  intent_id   TEXT NOT NULL REFERENCES payment_intent(id),
  from_status TEXT NOT NULL,
  to_status   TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  at          TIMESTAMP NOT NULL
);
```

## Indexes

- `payment_intent (payee_rail, payee_value_norm)` — dedupe/lookup on a normalized,
  encrypted identifier (deterministic encryption or a keyed HMAC index column).
- `payment_intent (status, expires_at)` — the expiry purge sweep + the guarded
  transition predicate.
- `collection_attempt (intent_id)`, plus the **UNIQUE** on `idempotency_key`.

## The exactly-once guarantee (implementation)

```sql
-- capture proceeds ONLY if exactly one row transitions:
UPDATE payment_intent
   SET status = 'collecting'
 WHERE id = :id
   AND status IN ('created','link_opened')
   AND :now < expires_at
RETURNING id;               -- zero rows => 409 (already collecting/collected/expired)
```
Layer 2 is the `UNIQUE(idempotency_key)` on `collection_attempt` (server-derived
key). The two together + a transactional outbox for dispatch make a double
side-effect *structurally impossible*. See
[spec/04](../spec/04-server-api-contract.md#two-layer-idempotency-on-collect-mandatory).

## Audit — split store

- **Non-PII ledger** (tamper-evident, hash-chained): `{request_id, amount_minor,
  currency, result, correlation_id, timestamp}`.
- **PII payload** (separately encrypted, crypto-shreddable, keyed by `request_id`):
  `{instrument_fingerprint, ip, user_agent}`. Erasure = drop the per-record key;
  the ledger stays intact. Kept out of log shipping.

## `currency_metadata` (reference)

`{ currency CHAR(3) PK, exponent INT, symbol TEXT }` — the single source of truth
for minor-unit scaling. `AED → 2` (MVP); `JPY → 0`, `KWD → 3` show why the exponent
is data, not a hardcoded `/100`.
