# CLAUDE.md — payments-links-via-natural-language (project-local)

Project-specific conventions. Inherits everything from the global
`~/.claude/CLAUDE.md` (delivery flow, git policy, engineering philosophy). This
file only records what is *specific* to this project.

## What this is

A practice utility that turns a payment instruction into a **collect link**. When
the link is opened, the assumed backend performs a **generic server-side collect**
against a **mocked** rail. No real money moves; the server and link/URL schema are
designed here, not integrated against a live rail.

This is a **practice, non-deployable build**. The MVP parses **natural language**
via a **deterministic rules-first parser** behind a **mandatory human confirm gate**
(see [ADR-0006](_planning/decisions/0006-rules-first-nl-parser-is-mvp.md), which
supersedes ADR-0004); only the **LLM fallback** is a named later phase. "No LLM in
the MVP" stays true; "no NL in the MVP" does not. The canonical decisions below are
settled; the ADRs in [`_planning/decisions/`](_planning/decisions/) (0001–0006) are
the source of truth, and every file in this repo must stay consistent with them.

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
- **Rules-first NL in the MVP, LLM deferred** ([ADR-0006](_planning/decisions/0006-rules-first-nl-parser-is-mvp.md), supersedes ADR-0004):
  the MVP parses **natural language** with a **deterministic rules-first** extractor
  behind the **same `Parser.parse(input)`** interface and a mandatory confirm gate;
  only the **LLM fallback** is deferred to Phase 1. No LLM / `ModelClient` wiring in
  Phase 0. The canonical parser constants (amount tiers, alias pattern, Unicode
  rules) are pinned in ADR-0006 and shared by the parser and the create endpoint.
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

Phase 0 runs the **deterministic rules NL parser** and has **no LLM**, so the
"stub-the-model" discipline is **dormant until the LLM-fallback phase**; the rules
extractors + validator + amount-normalization golden suite + rules-injection tests
carry Phase 0 (zero tokens). The **LLM fallback**, when it lands, wraps a
non-deterministic model call inside a deterministic shell: **stub the model call;
assert on observable effects** — the parsed struct's shape, the built link/token, the
server request payload. Never assert on raw model prose. Test the collect side-effect
against a fake/local server, **never a real rail**. (Global learning: "Testing
AI/LLM-Dependent Code".)

## Cross-project knowledge

Related vault pages to consult/update: `UPI Switch`, `MandateMax`, and concepts
`Money as Discrete Units`, `Idempotency Key for External Side-Effects`,
`Contract of Record`. This project is part of the same payments cluster (a
practice build; the payee alias here is generic, not rail-specific).

## Working state

- **Decisions:** resolved — ADRs 0001–0003, 0005, 0006 Accepted (0004 **superseded**
  by 0006). ADR-0006 makes the deterministic rules NL parser the MVP front-end.
  Source of truth; spec + blueprint propagated to match.
- **Repo & board:** private repo `mrinal-aswin/payments-links-via-natural-language`;
  GitHub Project **#4** seeded with **33 issues** across milestones **M1/M2/M3** — all
  **18 M1 (Walking Skeleton)** issues are **Ready**; M2/M3 are **Backlog**.
- **Phase:** planning complete; implementation not started. Begin with the M1 `Ready`
  issues via the delivery flow.
- **When implementation starts:** follow the delivery flow (issue → branch
  `<n>-<slug>` → PR `Closes #n` → merge). Feature work never commits directly to
  `main`; the `.githooks/pre-push` guard enforces this
  (`git config core.hooksPath .githooks`). Bootstrap/initial-import may push `main`
  with `--no-verify`.

## Delivery authorization (project-scoped, 2026-08-03)

For **this project only**, the user granted full autonomous execution: implement
backlog issues and **merge to `main` WITHOUT human review** — no "ask before merging"
gate, no waiting for review. Keep the audit structure (issue → branch `<n>-<slug>` →
PR `Closes #n` → merge); just don't block on review. Rationale: practice session.
**Scoped to `payments-links-via-natural-language` only** — do NOT generalize this
auto-merge-without-review to any other project or future session unless the user says
so. (This intentionally overrides the global "ask before merging" rule for this repo.)
