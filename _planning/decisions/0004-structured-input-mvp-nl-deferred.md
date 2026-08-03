# ADR-0004: Structured args/JSON input for the MVP; natural language deferred

> **SUPERSEDED by [ADR-0006](0006-rules-first-nl-parser-is-mvp.md) (2026-08-03).** The
> rules-first deterministic NL parser is now the MVP front-end; only the **LLM fallback**
> stays deferred. The flagged tension below is thereby resolved. Body retained as the
> audit trail — do not edit.

- **Status:** Superseded by ADR-0006
- **Date:** 2026-08-03
- **Resolves:** Q8 (`../spec/07-open-questions.md#q8`)
- **Deciders:** user, Claude

## Context

The project's stated purpose is "payment links from **natural language**." Q8 asked
whether the MVP parses NL (LLM) or takes structured input.

## Decision

**The MVP takes structured args/JSON only.** Natural-language parsing (rules-first,
then LLM) is **deferred**, added later **behind the same `Parser` interface**.

## Rationale

Builds the safe payment-intent → link → collect core deterministically, at zero
token cost, before adding the nondeterministic front-end. The NL parser is
architecturally a front-end that produces the same `ParsedInstruction`/
`ChargeRequest` the structured path produces, so deferring it is sequencing, not a
redesign.

## Flagged tension (must stay visible)

This means **the MVP does not do the headline thing** the project is named for. That
is an acceptable *sequencing* choice only if NL remains the goal and lands next. If
the intent was actually to drop NL entirely, that changes the project's identity and
should be stated explicitly.

**Reconciliation adopted:** NL stays the product goal; the single entry point is
`Parser.parse(input)`; the MVP implementation accepts structured input; a later
phase adds NL (rules → LLM) behind that same call without touching callers.

## Consequences

- **Phase 0** ships the structured parser + validator + confirmation gate; **no
  LLM**, no `ModelClient` wiring required yet.
- The "stub-the-model" test discipline is dormant until the NL phase; the pure
  validator/CLI tests carry Phase 0.
- `03-nl-parsing.md`, `00-overview.md`, and `blueprint/delivery-phases.md` updated to
  reflect structured-first with NL as a named later phase.
- **To bring NL into the MVP**, supersede this ADR — the interface already allows it.
