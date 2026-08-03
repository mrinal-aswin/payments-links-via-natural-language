# Architecture Decision Records (ADRs)

One record per **resolved** open question from
[`../spec/07-open-questions.md`](../spec/07-open-questions.md). An open question
becomes an ADR the moment we agree on an answer during brainstorming. This keeps
the "why" auditable and stops us re-litigating settled choices.

## Rules

- Number sequentially: `0001-title.md`, `0002-title.md`, …
- Never delete an ADR. To reverse one, add a new ADR that supersedes it and mark
  the old one `Superseded by ADR-NNNN`.
- Each ADR links back to the open-question ID it resolves (e.g. `OQ-1`).
- Copy [`0000-template.md`](0000-template.md) to start.

## Index

| ADR | Title | Status | Resolves |
|-----|-------|--------|----------|
| [0001](0001-payer-auth-none-mvp-non-deployable.md) | No payer auth in MVP → MVP non-deployable | Superseded by ADR-0007 | Q1 |
| [0002](0002-currency-aed-generic-rail.md) | Currency is AED; generic (non-UPI) payee handle | Accepted | Q2 |
| [0003](0003-anonymous-create.md) | Anonymous link creation in the MVP | Superseded by ADR-0008 | Q3 |
| [0004](0004-structured-input-mvp-nl-deferred.md) | Structured input for MVP; NL deferred | Superseded by ADR-0006 | Q8 |
| [0005](0005-remaining-mvp-defaults.md) | Remaining MVP defaults (collect/amount/failure/lifecycle/PSP/tenancy) | Accepted | Q4, Q5, Q6, Q7, Q9, Q10 |
| [0006](0006-rules-first-nl-parser-is-mvp.md) | Rules-first NL parser is the MVP front-end; LLM fallback deferred | Accepted | Q8 (supersedes ADR-0004) |
| [0007](0007-payer-auth-at-capture.md) | Payer auth at capture (M3 deployability gate) | Accepted | supersedes ADR-0001 |
| [0008](0008-authenticated-merchant-create.md) | Authenticated merchant create + velocity caps | Accepted | supersedes ADR-0003 |
| [0009](0009-sandbox-real-rail.md) | Real rail behind a live flag + sandbox smoke gate | Accepted | M3 rail |
| [0010](0010-adopt-stripi-design-language.md) | Adopt Stripe-inspired "Stripi" UI design language | Accepted | UI theme (supersedes M4 Nomod theme) |
| [0011](0011-gemini-first-llm-fallback-provider.md) | Gemini is the first real LLM fallback provider (behind the ModelClient port) | Accepted | M2 LLM fallback (builds on ADR-0006) |
| [0012](0012-free-tier-deploy-render.md) | Free-tier deploy target is Render (ephemeral SQLite for the mock demo) | Accepted | M6 deploy target (Fly.io now paid) |

_All 10 open questions resolved (2026-08-03). ADR-0006 re-sequences Q8: the deterministic
rules NL parser is now the MVP front-end (Phase 0); only the LLM fallback stays deferred to
Phase 1. Spec + blueprint propagated to match. ADR-0011 completes that fallback by wiring a
real Gemini provider behind the port — the deterministic core and all safety invariants are
unchanged._
