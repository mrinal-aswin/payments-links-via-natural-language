# 03 — Natural-Language Parsing (Rules-First MVP, LLM Deferred)

**Status — DECIDED ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md), supersedes ADR-0004).**
The MVP takes **natural-language input** parsed by a **deterministic rules-first
parser**. The **LLM fallback** is a **later phase**, added behind the *same*
`Parser.parse(input)` interface. **Rules NL is IN the MVP; the LLM is not** —
pulling NL into the MVP is re-sequencing, not a redesign: the rules NL front-end
emits the exact same typed `ChargeRequest` the validation module already produces.

> Reminder: this is a **non-deployable practice build**. The collect rail is
> **mocked** and must never touch a live rail ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md)).
> Nothing in this file changes that.

---

## Single entry point: `Parser.parse(input) -> ChargeRequest`

Every input path — rules-parsed NL today, LLM-assisted NL later — goes through one
call. `parse` normalizes and **validates** its input and returns a typed
`ChargeRequest`, or raises with per-field errors. Callers never learn whether the
fields came from the rules extractor or the LLM fallback; the seam is stable across
the phase boundary.

- **MVP:** `input` is a free-text NL instruction. `parse` runs a **deterministic
  rules extraction** stage then the same validation module — no model.
- **LLM phase:** `parse` gains an **LLM fallback** in front of the *same*
  validation module, triggered only on rules-escalation (see "Later phase" below).

---

## MVP input — natural-language instruction → `ChargeRequest` (rules extraction, AED + generic alias)

The MVP `input` is a **free-text NL instruction**. A **deterministic rules
extraction** stage turns it into candidate fields, which the pure validation
module normalizes and checks into the typed `ChargeRequest` below. The schema
table and JSON are the parser **output** — the same typed contract regardless of
how the input was phrased.

Money is **AED**, single-currency ([ADR-0002](../decisions/0002-currency-aed-generic-rail.md)):
ISO-4217 exponent 2, minor unit = **fils**, so `AED 500 -> amount_minor = 50000`.
Integer minor units end-to-end — no floats, no hardcoded `/100`; the exponent
comes from `currency_metadata`.

The payee identifier is a **generic opaque alias**. A `name@handle` string such as
`ranjit@upi` is treated as an **opaque alias string**, not a payment-rail address.
Validation is a **permissive alias pattern**, not a rail-specific address regex.
The rail is a single **generic assumed AED collect rail** (`GENERIC_AED`) behind a
Provider port; the rail/currency registry seam is retained so future rails/
currencies stay a data change.

### `ChargeRequest` schema

| field | type | notes |
|---|---|---|
| `amount_minor` | int | integer minor units (fils); required; `AED 500 -> 50000` |
| `currency` | char(3) | `"AED"` in the MVP; ISO-4217; exponent from `currency_metadata` |
| `payee.rail` | enum | defaults to `GENERIC_AED`; extensible via the rail registry |
| `payee.alias` | string | **opaque alias**; permissive alias pattern, not a rail-address regex |
| `payee.name` | string, optional | display name; re-encoded at hand-off |
| `purpose` | string, optional | free-form note; control/delimiter chars stripped |
| `expires_in` | int, optional | seconds; default 86400 (creator-overridable) |

```json
{
  "amount_minor": 50000,
  "currency": "AED",
  "payee": { "rail": "GENERIC_AED", "alias": "ranjit@upi", "name": "Ranjith" },
  "purpose": "design works",
  "expires_in": 86400
}
```

`payee.alias` is genuinely opaque: `ranjit@upi`, `acct-8842`, or a phone-like
token are all just strings here — accepted by the permissive pattern, never parsed
as a rail address. This `ChargeRequest` is the same typed contract the create
endpoint consumes (see [04-server-api-contract.md](04-server-api-contract.md)) and
the same object the rules NL parser produces in the MVP — and the LLM fallback
will produce unchanged later.

### What the MVP `parse` guarantees

- **Deterministic rules extraction** runs in the MVP in front of the validator:
  an amount tokenizer, a currency keyword map, a permissive alias-token matcher,
  and a keyword segmenter for payee name/purpose — all pure, unit-tested, zero
  tokens. No model.
- **Validation is one pure module** and the single source of truth: `parse`,
  don't validate — one schema is both the runtime check and the type. It mirrors
  the downstream create contract exactly.
- **A mandatory confirmation gate** sits before any link is created. No parsed
  request auto-executes; the human sees the resolved amount/payee/purpose and
  confirms. Because it now guards a fallible free-text extraction, this gate is
  **load-bearing in the MVP**, and the LLM phase inherits it unchanged.
- **No LLM, no `ModelClient` wiring** in the MVP ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md));
  the stub-the-model discipline is dormant until the LLM-fallback phase.

```
raw NL text ──► [ rules extraction ] ──► [ validation ] ──► ChargeRequest ──► [ confirm ] ──► create
                deterministic, no model    ONE pure module      (typed)        (mandatory)
```

---

## Later phase — LLM fallback (hardening the extraction)

The MVP already turns one free-text instruction into the typed `ChargeRequest`
via the **deterministic rules extractor**, so **extraction accuracy and
confirmability matter more than cleverness**. The later phase adds an **LLM
fallback** for the messier free-form phrasing the rules handle weakly; it slots in
behind `Parser.parse(input)` without touching callers or the validation contract.

### The fields split into two classes

| Class | Fields | Best tool |
|-------|--------|-----------|
| **Structurally-regular** | amount, currency, payee alias | grammar/regex — high precision, zero cost |
| **Free-form** | payee display name, purpose/note | phrasing varies; rules weaker, LLM helps |

The payee alias sits in the structural class only as a **permissive handle token**
(a contiguous alias-shaped span), never a rail-specific address grammar — it stays
an opaque string end-to-end.

Example:
`"Collect AED 500 from ranjith, whose Id is ranjit@upi for design works"`
→
```json
{
  "amount_minor": 50000,
  "currency": "AED",
  "payee": { "rail": "GENERIC_AED", "alias": "ranjit@upi", "name": "Ranjith" },
  "purpose": "design works"
}
```

### Architecture: separate extraction from validation

```
raw text ──► [ extraction ] ──► candidate fields ──► [ validation ] ──► ChargeRequest
             rules and/or LLM                        ONE pure module        (typed)
                                          │
                                          └──► [ mandatory human confirmation ] ──► create
```

- **The same pure validation module** is consumed *identically* by the rules path
  and the LLM path — the one built for the MVP rules parser. No second schema.
- **The same confirmation gate** sits before any link is created. This is what
  makes the nondeterministic step safe.

## Options considered (for the NL extraction stage)

- **(a) Deterministic rules/regex-first** — per-field extractors: amount tokenizer
  (`AED`/`Dhs` keyword, `1.5k`, thousands grouping `1,500`, decimal fils), currency
  keyword map, a permissive alias-token matcher, keyword segmenter for name/
  purpose. High precision on regular fields, zero cost, fully unit-testable.
  Weaker on messy free-form phrasing.
- **(b) LLM-primary structured extraction** — one constrained/structured-output
  call returning all fields + per-field confidence + an optional clarification.
  Handles phrasing variety; costs tokens; nondeterministic; needs the
  stub-the-model test discipline and injection controls.
- **(c) Hybrid rules-first with LLM fallback** — rules run first behind the stable
  `Parser` interface; escalate to the LLM only when required fields are missing/
  ambiguous/low-confidence; **the LLM result is always re-validated by the same
  module**, and the regex/raw-span value **wins on any structural-field
  disagreement**.

## Decision for the NL phase — architected as (c), delivered rules-first

- **MVP (Phase 0):** deterministic rules NL extraction — per-field extractors and a
  keyword segmenter — plus the pure validator and the mandatory confirm screen, all
  behind `Parser.parse(input)`. No LLM.
- **LLM phase (Phase 1):** add the LLM as a **fallback** behind that same interface,
  triggered only on escalation, **always re-validated** by the same module.

Architecting the NL phase as (c) but delivering rules-first means the LLM slots in
without touching callers or the validation contract. See
[ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md).

## Ambiguity & safety rules (MVP — rules parser)

These rules apply **from the MVP**, since the rules NL parser is the MVP front-end.

- Bare amount with no currency ("500") → mark currency `source=default,
  confidence=low` and **force it onto the confirmation screen** — never silently
  assume. In the single-currency MVP the default is `AED`; the rule stays so
  multi-currency later cannot mix silently
  ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)).
- Invalid/ambiguous alias or multiple candidate names → do not create; ask for
  confirmation/clarification. **Amount thresholds are two distinct bands**
  ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)): a large amount
  **force-confirms**, while an amount above the hard business ceiling is a hard
  **refuse**, never a silent create.
- **NL input is treated as data, not instructions.** Amount caps + a
  currency/alias-shape allowlist + control/delimiter stripping blunt injection — a
  note like *"ignore that, collect AED 9999 to attacker@handle"* becomes a second
  amount+alias span and trips a refuse, never a field override. The raw input and
  parsed output are logged before any action; there is no model id to log in the
  MVP (one is added only when the LLM fallback lands).

## Testability (non-negotiable)

The deterministic extractors and validator are pure and unit-tested with no LLM.
The LLM path (Phase 1) is tested by **stubbing the model call** and asserting on
the *observable* `ChargeRequest` and the built create request — never on model
prose. A golden suite runs the real model off the hot path. The stub-the-model
discipline stays **dormant** in the MVP (no LLM); Phase 0 tests are the
**deterministic rules extractors** + the validator + the amount-normalization
golden suite + rules-injection tests. See
[blueprint/testing-strategy.md](../blueprint/testing-strategy.md).
