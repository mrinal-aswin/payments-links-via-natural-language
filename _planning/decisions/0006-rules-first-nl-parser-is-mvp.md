# ADR-0006: Rules-first deterministic NL parser is the MVP front-end; LLM fallback still deferred

- **Status:** Accepted (supersedes [ADR-0004](0004-structured-input-mvp-nl-deferred.md))
- **Date:** 2026-08-03
- **Resolves:** Q8 (`../spec/07-open-questions.md#q8`) — re-sequences the answer recorded in ADR-0004
- **Deciders:** user, Claude

## Context

The project is named for turning **natural language** into a payment-collect link.
[ADR-0004](0004-structured-input-mvp-nl-deferred.md) deferred NL parsing and shipped
a **structured-input-only** MVP, explicitly flagging the tension that *"the MVP does
not do the headline thing."* On re-homing the project (to
`payments-links-via-natural-language`) the user re-centered natural language as the
headline and chose to pull it into the MVP — provided it is done safely.

The prior spec already **architected** for NL (the `Parser.parse(input)` seam,
rules-first-then-LLM as option (c), NL-treated-as-data, a mandatory confirm gate). So
this is a **re-sequencing + hardening**, not a redesign.

## Options considered

1. **Keep structured-input MVP, NL deferred (ADR-0004)** — safest to build, but the
   MVP never does the headline thing; rejected by the user's re-centering.
2. **Rules-first deterministic NL parser in the MVP; LLM fallback deferred (chosen)**
   — delivers the headline via a deterministic, zero-token, fully unit-testable
   parser, gated by human confirm; no nondeterminism moves (mock) money.
3. **Full LLM NL extraction in the MVP** — maximum phrasing coverage, but adds
   nondeterminism, token cost, credentials, the stub-the-model test burden, and a
   prompt-injection surface to the MVP. Deferred as the Phase-1 fallback.

## Decision

Supersede ADR-0004. The **deterministic, RULES-FIRST** natural-language parser **IS
the MVP front-end** (Phase 0 / Milestone M1). It sits behind the same
`Parser.parse(input) -> ChargeRequest` seam and behind a **MANDATORY human
re-validate + confirm gate**: no parsed instruction auto-mints a link or moves money.
The **LLM fallback REMAINS DEFERRED** to Phase 1 / M2 — there is **NO LLM and NO
`ModelClient` wiring in the MVP**.

All other MVP decisions are unchanged: non-deployable practice build; mocked
`GENERIC_AED` rail ([ADR-0005](0005-remaining-mvp-defaults.md)); no payer auth
([ADR-0001](0001-payer-auth-none-mvp-non-deployable.md)); anonymous create
([ADR-0003](0003-anonymous-create.md)); single-currency AED
([ADR-0002](0002-currency-aed-generic-rail.md)); async request-to-pay + exactly-once
collect + opaque token / leak-proof page / frozen-and-hash-bound terms / uniform 404
([ADR-0005](0005-remaining-mvp-defaults.md)).

**Key distinction to hold across the whole corpus:** *"no LLM in the MVP"* stays
**TRUE**; *"no NL in the MVP"* is **NO LONGER TRUE**.

## Rationale

The rules parser is deterministic, costs zero tokens, is fully unit-testable, and is
gated by the mandatory confirm — so the headline feature ships without letting a
fallible/nondeterministic step move money. The LLM's real costs (nondeterminism,
tokens, credentials, prompt-injection surface) stay out of the MVP behind the same
seam, so adding it later is sequencing, not a rewrite.

## Consequences

- Resolves the ADR-0004 flagged tension: the MVP now **does the headline NL thing**
  via the deterministic rules parser, from Phase 0.
- Phase 0 grows to include the deterministic extraction stage in front of the
  existing validator: amount tokenizer (AED/Dhs keyword, `1.5k`, thousands grouping,
  decimal fils), currency keyword map, permissive alias-token matcher, keyword
  segmenter for payee name / purpose — all pure, unit-tested, zero tokens.
- The **re-validate + confirm gate is now LOAD-BEARING in the MVP**: it guards a
  fallible free-text extraction, not merely a control inherited by a future phase.
- **NL is treated as DATA in the MVP**: amount caps + currency/alias-shape allowlist
  + control/delimiter stripping apply from Phase 0. Prompt-injection surface remains
  nil because there is still no LLM.
- Test discipline: Phase 0 tests are the pure rules extractors, the validator, the
  amount-normalization golden suite, and **rules-level injection tests**. The
  stub-the-model discipline stays **dormant** (no model exists). Amount-normalization
  golden tests and NL-injection tests **move from Phase 1 to Phase 0**.
- Milestone re-labelling: **M2** title changes from *"Hardening + Natural Language"*
  to *"Hardening + LLM fallback"*. M1 gains the rules NL parser; M3 unchanged.
- The **stored/server contract is UNTOUCHED**: the create endpoint still consumes the
  same typed `ChargeRequest`, so `spec/06-domain-model.md` and
  `blueprint/data-model.md` need no functional change — only the input *shape*
  upstream of `parse` flips from structured to free-text NL.
- Bringing the LLM into the MVP would require a further ADR; the `Parser.parse()` seam
  already allows it with no caller changes.

## Hardening decisions folded in from the adversarial verify (V1/V2)

Pulling a fallible parser to the front of the money path surfaced items that this ADR
pins so the corpus is authored from one canonical source (the parser and the create
endpoint **import** these, never redefine them):

1. **Canonical amount tiers (shared constants module).** Exact integer fils, no floats:
   - `AMOUNT_MINOR_MAX_ABS = 1_000_000_000_000_000` — structural overflow guard → **reject** (`amount_malformed`).
   - `HARD_MAX_MINOR = 100_000_000` fils (AED 1,000,000.00) — business ceiling → **REFUSE** (`amount_exceeds_max`).
   - `LARGE_AMOUNT_CONFIRM_MINOR = 1_000_000` fils (AED 10,000.00) — at/above → **force-confirm** (`amount_large`).
   These are **tunable practice-build defaults**. The **create endpoint independently
   re-applies `HARD_MAX_MINOR` and the alias pattern** as a parser-bug backstop; a CI
   test asserts parser cap == server cap.
2. **Above-cap semantics are two distinct thresholds** (resolves the REFUSE-vs-confirm
   conflict): **force-confirm** in the `[LARGE, HARD_MAX]` band; **hard REFUSE** above
   `HARD_MAX_MINOR`.
3. **Cap ownership.** The hard numeric ceiling (`HARD_MAX_MINOR`) is owned here
   (ADR-0006, parser + create). The **per-IP anti-abuse amount/velocity cap** is a
   separate ADR-0003 concern — do not conflate the two.
4. **Canonical alias pattern:** `^[A-Za-z0-9](?:[A-Za-z0-9._+-]*(?:@[A-Za-z0-9._+-]+)?)$`,
   length 3..64, **at most one `@`**, no whitespace/control/delimiter chars. **`%` is
   excluded** (no legitimate role; blocks encoding tricks). This single string lives in
   the shared `validate()` module and is quoted identically in `spec/05-security-model.md`.
5. **Unicode discipline (MVP):** NFC-normalize alias spans; **reject** bidi overrides
   (U+202A–202E, U+2066–2069) and zero-width (U+200B–200D, U+FEFF); a mixed-script /
   non-ASCII-default alias does **not** auto-accept → **force-confirm** ("non-standard
   characters detected"). **Full confusable-skeleton detection is DEFERRED** to the
   deployable phase (residual below).
6. **Normalization settled before presentation (invariant).** The confirm echo, the
   creator `confirm_binding_hash`, and the payer-side `terms_hash` are all computed over
   the **same** NFC-normalized bytes, so *confirmed == stored == collected* (WYSIWYC).
7. **Two hashes, distinct scopes.** The payer-side `terms_hash` binds `{amount_minor,
   currency, rail, value_norm}` only (economically load-bearing, normalized). The
   creator-side `confirm_binding_hash` covers a **wider** set (adds `name`, `purpose`);
   it is **CLI-enforced in the MVP** (the `--confirm` step recomputes over frozen bytes
   and never re-runs parse). A server-side `X-Confirm-Binding` drift check is the
   deployable-phase upgrade.
8. **`--confirm` / machine-consent.** Dry-run is the default and fires nothing.
   `--confirm` is required to create. A non-interactive `--yes` is a **machine-consent**
   mode that still requires `--confirm`, force-prints all disclosures, and **hard-blocks**
   on any force-confirm flag or `amount >= LARGE_AMOUNT_CONFIRM_MINOR`. "Confirm gate
   always on" means *disclosure + `--confirm` always required*, not *interactive y/N
   always required*.
9. **Parse-time audit log via the split store.** Log `{parser_version, resolved fields
   + confidence, decision, reason_codes, correlation_id}` to a non-PII tamper-evident
   stream; `raw_input` + alias/amount/purpose go only to the separately-encrypted,
   crypto-shreddable PII payload keyed by `request_id` (reuse the ADR-0005 split-store +
   retention seam). No model id is logged in the MVP (there is no model).
10. **Golden-suite fix:** the `amount_bare` flag fires **only** for a lone bare integer
    (`"500"`), never for grouped amounts (`"1,500"`).

## Security posture (V1 verdict: HOLDS THE BAR)

The rules parser is creator-side, strictly upstream of and structurally isolated from
every mechanism-level invariant (opaque token, leak-proof page, exactly-once collect,
frozen/hash-bound terms, uniform 404, money-as-minor-units, non-deployable guard).
Injection is defeated **structurally** by span isolation: an appended second
instruction becomes a second amount + alias and trips a REFUSE, never a field override.
**Two independent checkpoints — the creator confirm gate and the payer terms-hash
re-confirm — must both be defeated** to move (mock) money on divergent terms; no found
path defeats both.

## Residual risks (must close before any deployable build)

- Full confusable-skeleton homoglyph detection (item 5 — MVP does force-confirm only).
- Server-side `X-Confirm-Binding` drift check (item 7 — MVP binding is CLI-local).
- These are latent in the mock-rail MVP (no alias ever resolves to a real address) and
  are tracked as the M3/deployable gates alongside payer auth (ADR-0001).

## Files updated

New: this ADR. Superseded banner on ADR-0004; index row in `decisions/README.md`.
Propagated across `spec/00,01,02,03,05,07` and `blueprint/architecture, delivery-phases,
tech-stack, testing-strategy`. **No functional change** to `spec/04`, `spec/06`,
`blueprint/data-model` (input-shape-agnostic). `research/` left as the historical
pre-ADR-0006 provenance record.
