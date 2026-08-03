# 04 — Server API Contract

> Reflects ADRs [0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)-[0006](../decisions/0006-rules-first-nl-parser-is-mvp.md).
> ADR-0006 changes the input front-end (rules-first NL parse upstream), not this server contract.
> The MVP is **non-deployable** (no payer auth, mocked rail).

The server is **assumed to exist** — we design its contract (it is a
[Contract of Record](../decisions/) we own). The utility is a payment-collection
link: a client mints a `payment_intent` + shareable link; when the payer opens the
link and confirms, the server triggers a **collect** — the one dangerous,
must-not-double-fire side-effect — as an **async request-to-pay** against a
**mocked** generic AED rail.

## Auth contexts

- **Creator** — **anonymous** in the MVP ([ADR-0003](../decisions/0003-anonymous-create.md)):
  **no `Authorization` header on create**. Create returns a one-time
  `management_token` that the creator keeps; that token is the credential for
  revoke/cancel. Identity-free abuse controls apply: per-IP rate limiting + amount
  caps.
- **Payer / link** — the opaque capability token in the path
  (`/by-link/{token}`) resolves the intent and authorizes **VIEW only**. In a
  deployable build the collect would additionally require a real payer-auth step;
  the MVP **omits it** ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)),
  which is precisely why the build is non-deployable and the rail stays mocked.

## Shape: custom-method single resource, dual identifier

One resource, `payment_intents`, with colon-verb custom methods for actions.
Creator/status paths keyed by `id`; payer paths keyed by opaque `token`.

Rejected alternatives: body `action`-dispatch on one flat endpoint (weaker typing
for a money resource); full REST `collects` sub-collection (more surface than the
MVP needs — but the promotion path if [Q5](07-open-questions.md#q5) had flipped);
**webhook-only status (rejected — poll is the correctness baseline)**.

## Endpoints (MVP)

### 1. Create payment intent — anonymous
```
POST /v1/payment-intents
Idempotency-Key: 5f3c...(UUID)        // no Authorization header (anonymous create)

{ "payee":   { "rail": "GENERIC_AED", "alias": "ranjit@upi", "name": "ranjith" },
  "amount_minor": 50000,               // AED 500.00 in fils (exponent 2)
  "currency": "AED",                   // rail<->currency admissibility checked here
  "purpose":  "design works",
  "reference": "invoice-2043",
  "expires_in": 86400 }
```
```
201 Created
{ "id": "pi_3Nk9Zx", "object": "payment_intent", "status": "created",
  "amount_minor": 50000, "currency": "AED", "schema_version": 1,
  "management_token": "mgmt_9pQ...",   // one-time; the creator keeps this to revoke/cancel
  "link": { "url": "https://pay.example.com/i/7Gf3Qb9xK2mR4nT8vW1yZ",
            "token": "7Gf3Qb9xK2mR4nT8vW1yZ",
            "expires_at": "2026-08-04T11:00:00Z" } }
```
- `payee.alias` is a **generic opaque alias string** (not a rail-specific address);
  validated with a permissive alias pattern.
- The intent is **rejected** if the currency is inadmissible for the rail
  ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)) — an uncollectable
  intent can never be minted.
- Amount is **fixed at creation** and immutable after presentation.

### 2. Resolve link — payer (read-only, leak-proof)
```
GET /v1/payment-intents/by-link/{token}
```
Returns the **generic** shell only (no OG tags, `noindex`,
`Referrer-Policy: no-referrer`, `Cache-Control: no-store`). Sensitive fields load
client-side after an explicit user gesture. **Idempotent; never mutates state**, so
prefetch/unfurl bots cannot consume or fire anything.

### 3. Trigger collect — payer (explicit, exactly-once, async)
```
POST /v1/payment-intents/by-link/{token}:collect
Idempotency-Key: <server-derived from token+terms>   // client keys ignored
{ "confirm_terms_hash": "<hash of {amount_minor,currency,payee}>" }
```
```
202 Accepted
{ "id": "pi_3Nk9Zx", "status": "collecting",
  "attempt": { "id": "col_8Qr2", "status": "pending" } }
```
- **No payer-auth block in the MVP** (deferred; this is the non-deployable
  boundary). The collect dispatches an async request-to-pay to the **mocked**
  Provider — there is **no deep link / hand-off URL**; the server performs the
  collect itself.
- Two-layer idempotency (below). A distinct-key retry after the state already
  advanced → **409 Conflict**. A rail **timeout is `pending`, never `failed`, never
  auto-retried**. Single-use is enforced here by the atomic guard.

### 4. Retrieve status — poll-first
```
GET /v1/payment-intents/{id}     -> { status, attempt, ... }
```
Poll is the deterministic baseline (works in local dev with no public URL). For a
personal alias there may be no settlement callback, so **"paid" is never
over-claimed** — status stays `collecting`/`pending` until an authoritative signal.

### 5. Cancel / revoke — creator (management token)
```
POST /v1/payment-intents/{id}:cancel         // pre-collect
POST /v1/payment-intents/{id}:revoke-link     // invalidate a shared token
Authorization: Bearer <management_token>      // the one-time token from create
```
This is the revocation path that survives anonymous create.

### 6. Webhook (fast-follow latency layer — deferred to a deployable build)
Signed (HMAC, 5-min tolerance) delivery to a registered URL. **Never the sole
source of truth**; poll + independent reconciliation gate any "paid" state. Not in
the mocked MVP.

## Two-layer idempotency on collect (mandatory)

1. **Replay store** keyed by a **server-derived** idempotency key (`token + terms`):
   an identical retry returns the stored response, never re-hitting the rail.
   (Client keys are ignored → no idempotency poisoning.)
2. **Atomic conditional transition** — capture proceeds only if exactly one row
   changes:
   ```sql
   UPDATE payment_intent SET status='collecting'
   WHERE id=$1 AND status IN ('created','link_opened') AND now() < expires_at
   RETURNING id;
   ```
   A distinct-key retry finds zero rows → 409. Combined with a **transactional
   outbox** for the dispatch, a double side-effect is *structurally impossible*.

## Error taxonomy

Stable machine codes with an explicit `retryable` flag, e.g.
`invalid_request`, `intent_not_found` (uniform 404), `intent_expired`,
`terms_changed` (token voided), `already_collected` (409),
`rail_timeout` (pending, non-retryable-here), `rate_limited`,
`unauthorized` (bad/absent management token on cancel/revoke). Unknown custom
method / action → **400** (never silently ignored).
