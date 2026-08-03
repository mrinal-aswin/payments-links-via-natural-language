# 01 — Problem & Goals

## Problem

People frequently want to request money in plain language ("collect AED 500 from
ranjith for design works") and share a link that lets the other party pay. Doing
this safely is deceptively hard: the instruction is unstructured, the payee
identifier is an opaque alias that can carry identifying information, and the
resulting action moves money and is effectively irreversible. The product this
practice builds toward is that bridge — natural-language instruction → a safe,
shareable collect link → an exactly-once collect side-effect on an assumed
backend.

Natural language **is** what the MVP ships — parsed by a **deterministic
rules-first parser** behind the *same* `Parser.parse(input)` interface
([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md), superseding
ADR-0004). Only the **LLM fallback** is deferred to a later phase behind the same
call. The MVP therefore proves the safe payment-intent → link → collect core
deterministically **and** does the headline NL thing via rules — sequencing, not a
redesign.

This is a **practice project, and the MVP is explicitly non-deployable.** Per
[ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md) there is **no
payer authentication**, so the collect must **never touch a live payment rail** —
the rail is **mocked** behind a Provider port and no real money moves. A live-rail
feature flag defaults **off** and is forbidden from flipping until payer auth
exists. The README and CLI carry a loud **"non-deployable / mock-rail only"**
banner. The discipline, however, is production-grade: the point of the practice is
to build the money path to the full *mechanism-level* safety bar *while the rail is
a stub*, so a future production build is an extension rather than a rewrite.

## Users / actors

| Actor | Does | Trust context |
|-------|------|---------------|
| **Merchant / requester** | Creates the intent + link from a **natural-language instruction** (deterministic rules parse) + mandatory confirm, may revoke via a one-time `management_token` | **Anonymous** — no auth to mint a link ([ADR-0003](../decisions/0003-anonymous-create.md)); `merchant_id` is a nullable/`anonymous` seam. Identity-free abuse controls apply (per-IP rate limit, amount caps, uniform-404 token hygiene) |
| **Payer** | Opens the link, reviews frozen terms, confirms (POST) | **Proof-of-identity: NONE in the MVP** — authorized by link possession + explicit confirmation only. This missing control is *why* the MVP is non-deployable ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)); real payer auth is the production gate |
| **Preview/safe-link bots** | Auto-fetch shared links to build previews | Untrusted; must learn nothing and trigger nothing (leak-proof unauthenticated GET) |
| **Assumed backend + rail** | Stores intents, resolves tokens, triggers the collect | Single-tenant. Rail **fully mocked** behind a Provider port — one generic assumed AED collect rail (`GENERIC_AED`), [ADR-0002](../decisions/0002-currency-aed-generic-rail.md) / [ADR-0005](../decisions/0005-remaining-mvp-defaults.md) |

## Goals

1. **One demoable vertical slice per phase** (walking skeleton): natural-language
   input → parse → validate → store → link → resolve → **mock collect**, end-to-end.
2. **Deterministic NL in the MVP, LLM fallback next, behind one interface** — the
   single entry point is `Parser.parse(input)`. The MVP implements the
   **rules-first NL parser**; a later phase adds the **LLM fallback** behind that
   same call without touching callers
   ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)).
3. **Zero-cost, deterministic testability** — the rail sits behind an injectable
   Provider port, so the whole pipeline is tested at zero real charges against a
   mock. The model seam exists but is **dormant** in Phase 0 (no LLM, no
   `ModelClient` wiring); the deterministic rules parser carries Phase 0 and the
   stub-the-model discipline activates only in the LLM-fallback phase.
4. **Honest security while mocked** — the money path meets the full
   *mechanism-level* safety bar (opaque token, leak-proof page, exactly-once
   collect, frozen terms, uniform 404) even though the rail is a stub. The one
   control deliberately absent is payer auth, and its absence is exactly what
   keeps the MVP non-deployable — nothing insecure silently "bakes in".
5. **Extensibility as a data change** — adding a rail or currency is a registry
   edit (validator + supported-currency set), not an `if/elif` rewrite. The
   rail/currency registry seam is retained even though the MVP ships one rail
   ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)).
6. **Right-sized** — one datastore, one small HTTP service, a CLI as the first
   client. Modular monolith with ports-and-adapters seams.

## Success criteria (Definition of Done for the MVP)

A feature here is done only when it is: implemented, **tested** (the rules NL
parser + validator tested deterministically; the collect tested against a local
mock Provider), observable (structured logs correlated by intent/attempt id;
state transitions recorded), documented (spec/ADR updated), and safe (the money
path holds the full mechanism-level bar even mocked). See the
[server API contract](04-server-api-contract.md) for the endpoint shapes and
[blueprint/delivery-phases.md](../blueprint/delivery-phases.md) for sequencing.

## Explicit non-goals (MVP)

Being a PSP or ledger; handling raw card/PAN data (delegated to a PSP with hosted
fields in production, mocked in MVP); refunds/reversals/partial capture;
event-sourcing/double-entry; multi-currency FX / cross-border rails (the MVP is
single-currency AED); batch or multi-payee instructions; a polished non-technical
authoring UI; webhook-only status (poll-first is the correctness baseline). Each
non-goal has a designed-in seam so pulling it forward later is not a rewrite.

**Deferred, not dropped.** Three capabilities are out of the MVP by explicit
decision, each with the seam already in place to bring it forward without a
redesign:

- **LLM-based NL extraction (the LLM fallback)** — deferred behind the same
  `Parser.parse(input)` interface; the MVP ships the deterministic rules NL parser
  ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)).
- **Payer authentication** — deferred; its absence is the reason the MVP is
  non-deployable
  ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).
- **A live payment rail** — deferred; the rail stays mocked behind the Provider
  port and the live-rail flag stays off until payer auth exists
  ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md) /
  [ADR-0005](../decisions/0005-remaining-mvp-defaults.md)).
