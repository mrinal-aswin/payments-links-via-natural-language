# Blueprint — Architecture

## Shape: modular monolith, ports-and-adapters, one process

A payment-link builder **cannot** be closed by a CLI or a pure library — payers
redeem links asynchronously and the rail confirms via webhooks that must correlate
to a stored intent. **An always-on HTTP server is mandatory.** So the decision is
*layering*, not "which single interface": a headless domain core, wrapped by an
HTTP API that also hosts the payer link page and the webhook handler, with the CLI
as the first thin client.

```
          ┌──────────────────────────── HTTP API (Fastify) ────────────────────────────┐
 CLI ───► │  create route (anonymous)      payer routes (/by-link/{token})   status/poll │
(client)  └───┬───────────────────────────────┬───────────────────────────────┬────────┘
              ▼                                 ▼                               ▼
          ┌────────┐   ┌────────────┐   ┌────────────┐   ┌───────────────┐  ┌──────────┐
          │ parser │──►│ validation │──►│ intent     │◄─►│ link builder  │  │ trigger/ │
          │ (pure) │   │ (pure, SoT)│   │ store(port)│   │ (pure)        │  │ collect  │
          └───┬────┘   └────────────┘   └─────┬──────┘   └───────────────┘  └────┬─────┘
              │ (Phase 1)                      │                                   │
        ┌─────▼──────┐                   ┌─────▼──────┐                     ┌──────▼──────┐
        │ ModelClient│                   │  SQLite →  │                     │ Provider/   │
        │  port (LLM)│                   │  Postgres  │                     │ rail  port  │  ◄─ mocked in MVP
        └────────────┘                   └────────────┘                     └─────────────┘
```

## Components (the seams that make everything testable + swappable)

- **parser** — pure, deterministic, no I/O. In the MVP it parses **natural-language
  input** via a **deterministic rules-first** extractor → validated
  `ChargeRequest`/`PaymentIntent`. The **LLM fallback** is a later phase behind an
  injectable `ModelClient` port, always re-run through the same validator (rules
  propose, validators dispose). No `ModelClient` wiring in Phase 0. NL input is
  treated as **data** from Phase 0 (amount caps + allowlists blunt injection).
- **validation** — one pure module, single source of truth, consumed identically
  by both parser paths; mirrors the rail's schema.
- **intent store** — a repository **port** (SQLite for practice → Neon Postgres to
  harden). Holds the immutable `payment_intent`, the `collection_attempt` ledger,
  the `state_transition` log. Migrations versioned from day one.
- **link builder** — pure `PaymentIntent → opaque token URL`. The URL is a lookup
  key only.
- **server API** — thin HTTP layer (validate → delegate → return). Custom-method
  single resource, dual identifier (creator/status `id` / payer `token`). Create is
  **anonymous** and returns a one-time `management_token` for revoke/cancel.
- **provider/rail** — a single **generic AED collect rail** (`GENERIC_AED`) behind a
  **port**, **mocked in the MVP**. A **data-driven rail registry** (`rail →
  validator + normalizer + supported_currency_set`) keeps adding a rail a data change.
- **trigger/collect handler** — the one dangerous side-effect. Signature-verified,
  **exactly-once**, tolerant of retries/out-of-order/missed webhooks, acks fast;
  advisory side-effects wrapped so they never block the ack.

## Request / data flow for the example input

1. **CLI author** → `parse()` on the **natural-language instruction** (deterministic
   rules extraction) → `ChargeRequest`; `validate()` runs (amount>0, currency
   admissible for the rail, permissive alias pattern). **Mandatory confirmation:**
   dry-run prints the parsed request; `--confirm` required to create.
2. **POST /v1/payment-intents** (**anonymous** + `Idempotency-Key`) → immutable
   row, ≥128-bit CSPRNG token; returns the shareable URL + a one-time
   `management_token` — *zero sensitive data in the URL*.
3. **Sender pastes the link.** Preview/AV bots issue an unbidden GET →
   `GET /by-link/{token}` is read-only/idempotent and returns a **generic** page
   (no OG tags, `noindex`, `no-referrer`, `no-store`). Bots learn only an opaque id.
4. **Payer opens and verifies.** Details load client-side after a gesture; alias
   masked until tap. **NOTE:** there is **no payer authentication** in the MVP —
   this is exactly why the build is non-deployable and the rail stays mocked.
5. **POST /by-link/{token}:collect** — terms frozen + hash-bound; dispatched via a
   **transactional outbox**; **two-layer idempotency** (replay store + atomic
   conditional transition); rail timeout → pending, never auto-retry.
6. **Collect dispatch** — the server performs a **generic collect against the
   mocked Provider** (there is no deep link), built from stored values with strict
   validation, only now.
7. **Status** — **poll-first** (deterministic, works with no public URL); never
   over-claims "paid". Capture state advanced only by a server-side authority, never
   a client redirect. Audit written **before** the irreversible confirmation.

## Why not the alternatives

- *Pure CLI / library*: can't receive async payer redemption or webhooks.
- *Microservices*: unjustified operational cost for this scope — a modular
  monolith with ports gives the same swap-ability without the distribution tax. A
  durable queue is introduced only if webhook volume/latency demands it.
