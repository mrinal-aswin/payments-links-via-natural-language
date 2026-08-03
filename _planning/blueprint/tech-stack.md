# Blueprint — Tech Stack

Recommended, right-sized for a fast practice build that hardens without a rewrite.
Every risky dependency (model, rail, store, transport) sits behind a port, so the
choices below are **reversible**.

| Area | Choice | Why |
|------|--------|-----|
| Language / runtime | **TypeScript + Node** (or Python + FastAPI, equal-strength runner-up) | One language across API, parser, CLI, and a future web form — no client/server contract drift; first-class rail SDKs; type safety on money-adjacent code. Python+pytest is equally strong for the stub-the-model + local-fake-server patterns. |
| HTTP framework | **Fastify + Zod** | Minimal/fast; JSON-schema validation; **raw-body access for webhook signature verification**. Zod is the parser boundary and the single source of truth for the validated domain type. |
| Datastore | **SQLite (practice) → Neon Postgres (harden)**, behind a repository port | Same code on a zero-ops file for practice and serverless Postgres later. A relational DB gives the **unique constraints + atomic conditional updates** that make exactly-once collect structurally guaranteed, not luck. |
| ORM / migrations | **Drizzle** (Prisma as ergonomic alt) | SQL-first repository that runs identically on SQLite and Postgres; store swap = one adapter. Migrations versioned from day one. |
| Payment rail | **Single generic AED rail (`GENERIC_AED`) behind a Provider port; mocked in MVP** | Whole orchestration testable at zero cost. A real rail is deferred ([ADR-0005](../decisions/0005-remaining-mvp-defaults.md)); the port makes it reversible. |
| LLM fallback (Phase 1, deferred); rules NL parser (Phase 0) | **Structured-output / tool-calling model behind an injectable `ModelClient` port** | The MVP runs a **deterministic rules NL parser** ([ADR-0006](../decisions/0006-rules-first-nl-parser-is-mvp.md)); the **LLM fallback** is Phase 1 and slots in behind the same `Parser` interface without touching callers; always re-validated; monkeypatched in tests. |
| CLI | **commander (TS) / typer (Py)** | Thin, scriptable first client; **dry-run by default, `--confirm` gate** for any create/collect. |
| Token / crypto | **CSPRNG ≥128-bit URL-safe tokens; HMAC-SHA256 for webhook + internal envelope; KMS in production** | Opaque unguessable public tokens; signed short-lived tokens only for internal service-to-service (keys never reach the browser). |
| Observability | **Structured JSON logs correlated by request/intent/provider-event id; Sentry; `/healthz` + readiness** | Money-adjacent flow needs a correlated lifecycle trace + the state-transition audit table. Sentry is available in this environment. |
| Deployment | **Single container (Fly.io/Render); public HTTPS for webhooks; ngrok for local dev** | True modular monolith. A durable ack/process queue is added only if webhook volume/latency demands it — not at MVP. |

## Notes

- **AI-model choices** (if/when the LLM parser lands): default to the latest
  capable Claude models via the Anthropic SDK; put the call behind `ModelClient`
  so the provider and model id are config, and the test suite stubs it.
- **Secrets**: env-based, with an **empty-string-vs-unset guard** (a CI secret left
  unset is `""`, which behaves differently from absent). Signing keys and rail
  credentials are in `.gitignore` (`.env`, `*.key`, `*.pem`).
- The Language/runtime row is genuinely open if you're Python-first — flag it and
  I'll fold it into the relevant ADR.
