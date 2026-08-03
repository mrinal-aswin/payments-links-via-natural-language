# CLAUDE.md — nomod-practice-1 (project-local)

Project-specific conventions. Inherits everything from the global
`~/.claude/CLAUDE.md` (delivery flow, git policy, engineering philosophy). This
file only records what is *specific* to this project.

## What this is

A practice utility that turns a payment instruction into a **collect link**. When
the link is opened, the assumed backend performs a **generic server-side collect**
against a **mocked** rail. No real money moves; the server and link/URL schema are
designed here, not integrated against a live rail.

This is a **practice, non-deployable build**. The MVP takes **structured
args/JSON input** — natural-language parsing is a **named later phase**, not part
of the MVP (see [ADR-0004](_planning/decisions/0004-structured-input-mvp-nl-deferred.md)).
The canonical decisions below are settled; the ADRs in
[`_planning/decisions/`](_planning/decisions/) (0001–0005) are the source of
truth, and every file in this repo must stay consistent with them.

## Non-negotiable constraints (payments-specific)

1. **No PII or amounts in cleartext URL query strings.** A payee alias (e.g.
   `ranjit@upi`, treated as an **opaque, non-UPI** alias string), amount, and
   purpose must not sit in a shareable URL where they leak via history, referer
   headers, logs, and shoulder-surfing. The link carries an **opaque
   server-stored reference/token only**; the sensitive intent lives server-side.
   (Aligns with the global privacy rule and the vault's payments cluster.)
2. **Money is discrete minor units + ISO-4217 currency.** Never floats. Single
   currency for the MVP is **AED** (ISO-4217 exponent 2, minor unit = **fils**):
   `AED 500` is `{ amount_minor: 50000, currency: "AED" }`, with the exponent
   read from `currency_metadata` — no hardcoded `/100`. See vault concept
   *Money as Discrete Units* and [ADR-0002](_planning/decisions/0002-currency-aed-generic-rail.md).
3. **The MVP is explicitly NON-DEPLOYABLE and must never wire a live rail.** It
   has **no payer authentication** ([ADR-0001](_planning/decisions/0001-payer-auth-none-mvp-non-deployable.md))
   and **anonymous create** ([ADR-0003](_planning/decisions/0003-anonymous-create.md)),
   so the rail stays **mocked behind a Provider port**. A **live-rail feature
   flag defaults OFF** and must not flip until payer auth exists. The README and
   CLI carry a loud **"non-deployable / mock-rail only"** banner; that label is
   the safety control replacing the missing auth.
4. **The collect trigger is an external side-effect → exactly-once.** Opening the
   link twice must not initiate two collects. Enforce **two layers**: a
   server-derived idempotency-key replay store, an atomic conditional state
   transition, and a transactional outbox. See vault concept *Idempotency Key for
   External Side-Effects*.
5. **The collect action is irreversible-shaped → audit before act.** Persist the
   audit record (who/what/when) **before** triggering, even in practice.

## Decided defaults (ADRs 0001–0005)

- **Payee identifier & rail** ([ADR-0002](_planning/decisions/0002-currency-aed-generic-rail.md)):
  the utility is **not UPI-specific**. The payee id is a **generic opaque alias**;
  `name@handle` forms (e.g. `ranjit@upi`) are opaque alias strings. Validation is
  a **permissive alias pattern, not a VPA regex**. The rail is a single **generic
  assumed AED collect rail (`GENERIC_AED`)** behind the Provider port, with the
  rail/currency **registry seam retained** for future rails. There is **no deep
  link** — the hand-off is a generic server-performed collect against the mocked
  Provider.
- **Anonymous create** ([ADR-0003](_planning/decisions/0003-anonymous-create.md)):
  no merchant auth to mint a link, **no `Authorization: Bearer` on create** in the
  MVP. `merchant_id` is a nullable/`anonymous` seam. Identity-free abuse controls
  still apply: **per-IP rate limiting on create, amount caps, uniform-404 token
  hygiene**. Per-merchant velocity caps are moot without a merchant.
- **Structured input, NL deferred** ([ADR-0004](_planning/decisions/0004-structured-input-mvp-nl-deferred.md)):
  MVP accepts **structured args/JSON only**; NL parsing (rules-first, then LLM) is
  deferred behind the **same `Parser.parse(input)`** interface. **NL remains the
  product goal.** No LLM / `ModelClient` wiring in Phase 0.
- **Collect model & lifecycle** ([ADR-0005](_planning/decisions/0005-remaining-mvp-defaults.md)):
  **async request-to-pay** — collect records a `pending` `collection_attempt`;
  status resolves **poll-first** via a mock/internal signed callback; never
  over-claim "paid". Amount is **fixed at creation**, immutable after
  presentation. On failure, **FAILED is terminal**; retry mints a **new** link
  (`:collect` stays a singleton). Links are **single-use, 24h default TTL**
  (creator-overridable), **revocable via a one-time `management_token`** returned
  at creation; single-use is enforced on the collect trigger via the **atomic
  state guard**. PSP is **fully mocked** (Provider port). Tenancy is
  **single-tenant** with a `merchant_id` seam; at-rest encryption,
  retention/purge, and a split audit store are **retained** as recommended (cheap
  now; may be simplified for pure practice, but the seams stay).

## Retained mechanism-level safety (costs nothing regardless)

- **Opaque server-stored intent + token** — the URL carries **zero payment data**;
  token is **≥128-bit CSPRNG**.
- **Leak-proof unauthenticated GET page** — generic title, **no OpenGraph/Twitter
  tags**, `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **GET is read-only/idempotent**; all consumption is via **POST**.
- **Terms frozen at presentation**, confirmation **hash-bound**.
- **Uniform generic 404** for unknown/expired/revoked tokens (no existence oracle).
- **Money as integer minor units** with a currency-metadata exponent.
- **Audit-before-side-effect** on every irreversible-shaped action.

## Testing the LLM-dependent part

Phase 0 is structured-only and has **no LLM**, so the "stub-the-model" discipline
is **dormant until the NL phase**; the pure validator/CLI tests carry Phase 0. The
NL parser, when it lands, wraps a (possibly) non-deterministic model call inside a
deterministic shell: **stub the model call; assert on observable effects** — the
parsed struct's shape, the built link/token, the server request payload. Never
assert on raw model prose. Test the collect side-effect against a fake/local
server, **never a real rail**. (Global learning: "Testing AI/LLM-Dependent Code".)

## Cross-project knowledge

Related vault pages to consult/update: `UPI Switch`, `MandateMax`, and concepts
`Money as Discrete Units`, `Idempotency Key for External Side-Effects`,
`Contract of Record`. This project is part of the same payments cluster (a
practice build; the payee alias here is generic, not rail-specific).

## Working state

- **Decisions:** resolved — ADRs 0001–0005 are Accepted and are the source of
  truth. Spec and blueprint are being propagated to match.
- **Phase:** planning — no kanban board provided yet, so no feature branches and
  no implementation. Planning/spec docs only until the board is confirmed.
- **When implementation starts:** follow the mandatory delivery flow (issue →
  branch `<n>-<slug>` → PR `Closes #n` → review → merge). Never commit to `main`.
