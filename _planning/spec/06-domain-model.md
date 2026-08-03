# 06 — Domain Model

Two concerns are correctness-critical: **exact money representation** and
**exactly-once semantics on the collect side-effect**. The model makes rail
extensibility a *data change*, and treats every state transition as a recorded
event.

Recommended shape: `PaymentIntent` aggregate + a `Money` value object + a
rail-discriminated `PayeeIdentifier` (validator/normalizer registry) + an
append-only `CollectionAttempt` ledger + a `StateTransition` log. Full
event-sourcing / double-entry is **deferred** — the attempt ledger + transition
log are precisely the seam that lets us evolve into it without a rewrite.

## Money

- **Integer minor units end-to-end**, never float, never a hardcoded `/100`.
  `AED 500 → 50000` (fils, exponent 2).
- Currency is **ISO-4217**; the exponent comes from a `currency_metadata` table
  (single source of truth) — so `JPY` (exponent 0) and `KWD` (exponent 3) are
  correct for free. Same-currency arithmetic only; rounding at explicit
  boundaries. (Concept: *Money as integer minor units with a currency-metadata-
  driven exponent*.)

## `payment_intent` (aggregate root — immutable economic terms)

| field | type | notes |
|---|---|---|
| `id` | `pi_...` | intent id; used for status/poll and cancel/revoke |
| `merchant_id` | string, nullable | `anonymous` in the MVP; tenancy seam for later ([Q10](07-open-questions.md#q10)) |
| `amount_minor` | int64/bigint | integer minor units (fils); e.g. `50000` = AED 500.00 |
| `currency` | char(3) | ISO-4217 (`AED` in MVP); scale from `currency_metadata`; immutable after creation |
| `payee_rail` | enum | `GENERIC_AED` at MVP; extensible via the rail registry |
| `payee_value_norm` | string (**enc. at rest**) | normalized alias (lowercased); indexed by `(rail, value_norm)` |
| `payee_value_raw` | string (**enc. at rest**) | alias as entered, for display |
| `payee_name` | string (**enc. at rest**) | display name; validated + re-encoded for display |
| `purpose` | string (**enc. at rest**) | ≤~50 chars; control/delimiter chars stripped |
| `status` | enum | see state machine |
| `terms_hash` | string | hash of `{amount_minor,currency,payee}` frozen at presentation |
| `schema_version` | int | model evolution without changing the `/i/{token}` contract |
| `expires_at` | timestamp | absolute, server-stored; guarded transition, never a client clock |
| `created_by` / `created_at` | string / ts | audit |

## `payment_link` (child)

| field | type | notes |
|---|---|---|
| `token` | string, unique | **≥128-bit CSPRNG**, URL-safe; the only thing the URL carries |
| `intent_id` | fk | |
| `management_token` | string, unique | one-time token returned at creation; the credential to revoke/cancel under anonymous create ([ADR-0003](../decisions/0003-anonymous-create.md)) |
| `max_uses` / `uses` | int | single-use default (`max_uses=1`) in MVP ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)) |
| `expires_at` | timestamp | 24h default TTL, creator-overridable |
| `revoked_at` | ts, nullable | revocation sets this; resolve then returns a uniform 404 |

## `collection_attempt` (append-only ledger — the exactly-once guarantee)

| field | type | notes |
|---|---|---|
| `id` | `col_...` | |
| `intent_id` | fk | |
| `idempotency_key` | string, **UNIQUE** | server-derived from token+terms; the DB constraint is what makes double-collect impossible |
| `request_fingerprint` | string | canonical-param hash; same key+same fp → replay stored result; different → 422 key-reuse |
| `provider_ref` | string, nullable | rail's reference |
| `status` | enum | `pending`/`succeeded`/`failed`; timeout → stays `pending`, reconcile — never auto-retry |
| `response_snapshot` | json | first response, replayed on identical retry |
| `initiated_at` / `resolved_at` | ts | |

## `state_transition` (append-only)

`{intent_id, from, to, reason_code, at}` — every transition timestamped and
reason-coded; the seed of a future event stream.

## Audit — split store

See [security](05-security-model.md): non-PII tamper-evident hash-chained ledger +
separately-encrypted, crypto-shreddable PII payload keyed by `request_id`.

## `PayeeIdentifier` — rail-discriminated, registry-backed

A rail registry maps `rail → { validator, normalizer, supported_currency_set }`.
Adding a rail or currency is a **data change**, never an `if/elif` edit (concept:
*Data-driven dispatch over branching*). MVP wires `GENERIC_AED` (permissive alias
pattern, `AED`); the matrix enforces the rail↔currency admissibility check at
creation ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)) so an
uncollectable intent can never be minted.

## State machine

```
created ─► link_opened ─► collecting ─► { succeeded | failed | expired }
created | link_opened ─► { canceled | expired }
```

- `succeeded / failed / expired / canceled` are **terminal**; `failed` is terminal
  in the MVP (retry mints a new intent — [ADR-0005](../decisions/0005-remaining-mvp-defaults.md)).
- `:collect` is legal only from `created | link_opened`, enforced by the **atomic
  conditional UPDATE** with `now() < expires_at` inside the same transaction;
  expiry is a guarded transition, never an implicit sweep.
- `link_opened` requires an active token; `collecting` requires an active
  attempt; `succeeded` requires `captured == intent amount` (until partial capture
  becomes explicit).
- An edit to economic terms after presentation **voids the token** rather than
  re-pricing in place (terms are frozen at presentation and confirmation is
  hash-bound).
