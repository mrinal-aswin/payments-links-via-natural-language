# nomod-practice-1 — Payment Collect-Link Utility (NL is the goal)

> **First thing, on every fresh clone/machine — enable the guardrail:**
> ```bash
> git config core.hooksPath .githooks
> ```
> Git config is not cloned, so the `pre-push` guard that blocks direct pushes to
> `main` is otherwise silently inert. Do this before anything else.

> **NON-DEPLOYABLE — MOCK RAIL ONLY.** This is a practice build. The MVP has
> **no payer authentication** ([ADR-0001](_planning/decisions/0001-payer-auth-none-mvp-non-deployable.md)),
> so it must **never touch a live payment rail**. The rail is **mocked** behind a
> Provider port. The live-rail feature flag defaults **OFF** and must not be
> flipped until payer auth exists. No real money moves.

A utility that turns an instruction to collect money into a shareable **payment
collect link**. The MVP takes **structured input** (args / JSON) only; accepting
**natural language** is the product **goal**, deferred to a later phase behind the
same `Parser.parse(input)` interface ([ADR-0004](_planning/decisions/0004-structured-input-mvp-nl-deferred.md)).

```
Input (MVP — structured):
  { "amount": "AED 500", "payee_alias": "ranjit@wallet", "note": "design work" }

  "AED 500" is stored as integer minor units: amount_minor = 50000 fils
  (ISO-4217 exponent 2). "ranjit@wallet" is an opaque alias STRING — a generic
  payee identifier, not a rail-specific address.

Output:
  a single-use, shareable collect link. Opening it renders a read-only
  confirmation page; confirming POSTs a request-to-pay against the MOCKED
  AED collect rail (GENERIC_AED), and returns "pending" — never "paid".

Goal (later phase — ADR-0004):
  the same interface accepts natural language, e.g.
  "Collect AED 500 from ranjit (alias ranjit@wallet) for design work",
  parsed rules-first then LLM, behind the same Parser.parse(input) seam.
```

This is a **practice project**: the backend server and the URL schema are
designed/assumed here rather than integrated against a real payment rail.

## Status

**Decided.** All ten open questions are resolved. The
[ADRs](_planning/decisions/) (0001–0005) are the **source of truth**; the spec
and blueprint have been propagated to match.

Start here: [`_planning/decisions/README.md`](_planning/decisions/README.md)
(the ADR index) → then the [spec](_planning/spec/) and
[blueprint](_planning/blueprint/).

## Canonical decisions (source of truth = ADRs 0001–0005)

- **No payer auth in the MVP** → the MVP is **non-deployable** and the rail is
  **mocked**; live-rail flag defaults OFF until payer auth exists.
  ([ADR-0001](_planning/decisions/0001-payer-auth-none-mvp-non-deployable.md))
- **Single-currency AED** (ISO-4217 exponent 2; minor unit = fils; `AED 500` →
  `amount_minor = 50000`). The payee identifier is a **generic opaque alias
  string** — the `name@handle` form is treated as an alias, not a rail address,
  and validated with a **permissive alias pattern**. One **generic assumed AED
  collect rail** (`GENERIC_AED`) sits behind a Provider port; the rail/currency
  registry seam is retained for future rails. There is **no deep link** — the
  hand-off is a generic, server-performed collect against the mocked Provider.
  ([ADR-0002](_planning/decisions/0002-currency-aed-generic-rail.md))
- **Anonymous create** — no merchant auth and no `Authorization: Bearer` to mint
  a link; `merchant_id` is a nullable/"anonymous" seam. Revocation is via a
  one-time `management_token` returned at creation. Identity-free abuse controls
  still apply: per-IP rate limiting on create, amount caps, and uniform-404 token
  hygiene. ([ADR-0003](_planning/decisions/0003-anonymous-create.md))
- **Structured input for the MVP**; natural-language parsing (rules-first, then
  LLM) is deferred behind the same `Parser.parse(input)` interface. No LLM /
  ModelClient wiring in Phase 0; the stub-the-model discipline stays dormant
  until the NL phase. ([ADR-0004](_planning/decisions/0004-structured-input-mvp-nl-deferred.md))
- **Remaining MVP defaults** — async **request-to-pay** collect (records a
  `pending` collection_attempt; status resolves **poll-first** via a mock signed
  internal callback; never over-claims "paid"). Amount is **fixed at creation**,
  immutable after presentation. `FAILED` is **terminal**; a retry mints a **new
  link** (singleton `:collect`). Links are **single-use** with a **24h default
  TTL** (creator-overridable), revocable via the one-time `management_token`;
  single-use is enforced on the collect trigger by an atomic state guard. PSP is
  **fully mocked** (Provider port). Tenancy is **single-tenant** with a
  `merchant_id` seam; at-rest encryption, retention/purge, and a split audit
  store are retained as recommended seams (cheap now; may be simplified for pure
  practice, but the seams stay).
  ([ADR-0005](_planning/decisions/0005-remaining-mvp-defaults.md))

## Retained regardless (mechanism-level safety that costs nothing)

- Opaque server-stored intent + token; the **URL carries zero payment data**.
- Leak-proof unauthenticated GET page: generic title, **no** OpenGraph/Twitter
  tags, `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- GET is read-only / idempotent; **all consumption via POST**.
- Two-layer exactly-once collect: server-derived idempotency-key replay store +
  atomic conditional state transition + transactional outbox.
- Terms frozen at presentation; confirmation is hash-bound.
- Uniform generic 404 + `>=128-bit` CSPRNG token.
- Money as integer minor units with a currency-metadata exponent.
- Audit-before-side-effect.

## Delivery flow (mandatory)

Issue → branch (`<n>-<slug>`) → PR (`Closes #n`) → review → merge. Never commit
to `main` directly.

## Layout

| Path | What |
|------|------|
| `_planning/decisions/` | **Architecture Decision Records — the source of truth (ADRs 0001–0005)** |
| `_planning/spec/` | The specification (problem, URL schema, parsing, API, security, domain, open questions) |
| `_planning/blueprint/` | Implementation blueprint (architecture, stack, data model, testing, phasing) |
| `_planning/research/` | Design-exploration outputs that fed the spec |
| `.githooks/pre-push` | Guardrail blocking direct pushes to `main` |
| `CLAUDE.md` | Project-specific working conventions |
