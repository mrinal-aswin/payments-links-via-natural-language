# payments-links-via-natural-language — Payment Collect-Link Utility (NL is the MVP)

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

A utility that turns a **natural-language instruction** to collect money into a
shareable **payment collect link**. The MVP parses NL with a **deterministic
rules-first parser** behind a mandatory human confirm gate
([ADR-0006](_planning/decisions/0006-rules-first-nl-parser-is-mvp.md), which
supersedes ADR-0004); only the **LLM fallback** is deferred to a later phase behind
the same `Parser.parse(input)` interface.

```
Input (MVP — natural language, parsed by deterministic rules):
  "Collect AED 500 from ranjith, whose Id is ranjit@upi for design works"

  -> parsed to a typed ChargeRequest, then shown on a MANDATORY confirmation
     screen before anything is minted:
  { amount_minor: 50000,           # "AED 500" as integer fils (ISO-4217 exponent 2)
    currency: "AED",
    payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" },
    purpose: "design works" }
  "ranjit@upi" is an opaque alias STRING — a generic payee identifier, not a
  rail-specific address.

Output:
  a single-use, shareable collect link. Opening it renders a read-only
  confirmation page; confirming POSTs a request-to-pay against the MOCKED
  AED collect rail (GENERIC_AED), and returns "pending" — never "paid".

Deferred (later phase — ADR-0006):
  an LLM FALLBACK behind the same Parser.parse(input) seam, invoked only on
  escalation and always re-validated; the deterministic rules parser above is
  what ships in the MVP.
```

This is a **practice project**: the backend server and the URL schema are
designed/assumed here rather than integrated against a real payment rail.

## Status

**Planning complete; implementation in progress.** All ten open questions are
resolved; the [ADRs](_planning/decisions/) (0001–0006) are the **source of truth**
(ADR-0006 supersedes ADR-0004 — the rules-first NL parser is the MVP front-end).
Spec + blueprint propagated to match.

**Delivery:** GitHub Project [**#4**](https://github.com/users/mrinal-aswin/projects/4)
is seeded with **33 issues** across milestones **M1/M2/M3**; all **18 M1 (Walking
Skeleton)** issues start **Ready**, M2/M3 are **Backlog**.

Start here: [`_planning/decisions/README.md`](_planning/decisions/README.md)
(the ADR index) → then the [spec](_planning/spec/) and
[blueprint](_planning/blueprint/).

## Running it (practice build — mock rail, no real money)

```bash
git config core.hooksPath .githooks    # enable the main-push guard (first thing)
npm install
npm run typecheck && npm test          # deterministic, zero-token, no network

# See the whole thing work — natural language in, collect link out:
npm run cli -- demo "Collect AED 500 from ranjith, whose Id is ranjit@upi for design works"

# Or step by step:
npm run cli -- parse  "Collect AED 500 from ranjith for design works"          # dry-run, creates nothing
npm run cli -- create "Collect AED 500 from ranjith, id ranjit@upi for design" --confirm
npm run start                          # run the HTTP server (mock rail) on :8787
```

Stack: TypeScript + Fastify + Zod + `node:sqlite` (behind a store port) + commander,
tested with vitest. The rail is a `MockProvider` behind a Provider port; a live rail
is refused until payer auth exists (M3).

## Canonical decisions (source of truth = ADRs 0001–0006)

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
- **Rules-first NL in the MVP; LLM fallback deferred** — the deterministic rules
  parser is the MVP front-end behind `Parser.parse(input)` + a mandatory confirm
  gate. Only the **LLM fallback** is deferred behind the same interface. No LLM /
  ModelClient wiring in Phase 0; the stub-the-model discipline stays dormant until
  the LLM-fallback phase. The canonical parser constants (amount tiers, alias
  pattern, Unicode rules) are pinned in ADR-0006 and shared by the parser and the
  create endpoint.
  ([ADR-0006](_planning/decisions/0006-rules-first-nl-parser-is-mvp.md), supersedes ADR-0004)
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

## Delivery flow

Issue → branch (`<n>-<slug>`) → PR (`Closes #n`) → merge. Feature work never commits
to `main` directly (the `.githooks/pre-push` guard blocks it). **Project-scoped note
(2026-08-03):** for this practice repo the user authorized merging to `main` **without
review** — the flow is kept for its audit trail, but the review gate is waived here.
See [`CLAUDE.md`](CLAUDE.md).

## Layout

| Path | What |
|------|------|
| `_planning/decisions/` | **Architecture Decision Records — the source of truth (ADRs 0001–0006)** |
| `_planning/spec/` | The specification (problem, URL schema, parsing, API, security, domain, open questions) |
| `_planning/blueprint/` | Implementation blueprint (architecture, stack, data model, testing, phasing) |
| `_planning/research/` | Design-exploration outputs that fed the spec (historical) |
| `.githooks/pre-push` | Guardrail blocking direct pushes to `main` |
| `CLAUDE.md` | Project-specific working conventions + delivery authorization |
