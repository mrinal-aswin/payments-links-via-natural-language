# research — design-exploration provenance

The spec and blueprint were not written free-hand. They were synthesized from a
parallel **design-space exploration** (a multi-agent workflow) run at kickoff on
2026-08-03. This folder keeps the raw outputs so any spec claim is traceable to
where it came from.

## What was run

1. **Explore** — 7 independent design agents, one per dimension, each returning
   options + a recommendation + open questions + risks + assumptions:
   URL/link schema · NL parsing · server API contract · security model ·
   interface/architecture · domain model · delivery phasing & testing.
2. **Stress** — adversarial reviewers tried to *refute/break* the two
   security-critical recommendations (URL schema, security model). Both came back
   **"sound-with-fixes"** with 7 must-fix items each — those fixes are folded into
   [spec/05-security-model.md](../spec/05-security-model.md) and the open questions.
3. **Synthesize** — one lead-architect agent merged everything, deduped the open
   questions into a ranked list, and named the reusable concepts in play.

Totals: 10 agents, 0 errors, ~523k tokens.

## Files

| File | Contents |
|------|----------|
| `dimensions.json` | The 7 per-dimension design findings (raw) |
| `critiques.json` | The 2 adversarial security critiques (attacks, impact, fixes, verdict) |
| `synthesis.json` | The merged overview, architecture, data model, stack, ranked open questions, phasing, risks, cross-project concepts |

## How this maps to the spec

- `synthesis.masterOpenQuestions` → [spec/07-open-questions.md](../spec/07-open-questions.md)
- `synthesis.recommendedArchitecture` → [blueprint/architecture.md](../blueprint/architecture.md)
- `synthesis.dataModel` → [spec/06](../spec/06-domain-model.md) + [blueprint/data-model.md](../blueprint/data-model.md)
- `synthesis.recommendedStack` → [blueprint/tech-stack.md](../blueprint/tech-stack.md)
- `synthesis.phasing` → [blueprint/delivery-phases.md](../blueprint/delivery-phases.md)
- `critiques.json` must-fix items → [spec/05-security-model.md](../spec/05-security-model.md)

## Caveat

These are LLM-generated design inputs, adversarially checked but **not** ground
truth. They informed the spec; the spec's open questions are where human judgment
still decides. Trust the confirmed ADRs over any raw claim here.
