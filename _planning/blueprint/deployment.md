# Deployment Blueprint (mock-rail demo)

## Read first — what "deploy" means here

- This is a **non-deployable practice build**: the rail is **mocked/sandbox**;
  `LIVE_RAIL_ENABLED` defaults off and **refuses to flip without payer auth**
  ([ADR-0001](../decisions/0001-payer-auth-none-mvp-non-deployable.md) /
  [ADR-0007](../decisions/0007-payer-auth-at-capture.md)). **No real money moves.**
  Deploying publishes a **labeled demo** reachable on the internet — not a payments product.
- A genuine live launch would additionally need: a **real PSP adapter** behind the Provider
  port, payer auth ON, PCI-DSS scope + hosted-fields tokenization, retention/DPDP config,
  and legal/compliance sign-off. Out of scope — it supersedes the practice framing.
- **What I can't do:** create hosting accounts, accept ToS, enter payment methods, or run
  the deploy — those need your account + credentials. I produce every artifact so it's one
  command from you.

## Recommended shape — single container, one origin

Serve the **API + the built SPA + the leak-proof `/i/:token` page from one Fastify
process** (the modular monolith from [architecture.md](architecture.md)). One URL, no CORS,
TLS from the host.

- **Server:** Node 24 (for `node:sqlite`), Fastify. Add a static-serve for `web/dist` + an
  SPA fallback + the **generic leak-proof shell for `/i/*`** (`noindex`/`no-referrer`/
  `no-store`, no OG tags, no sensitive data — the SPA hydrates the details via `POST /details`).
- **Web:** `vite build` → `web/dist`, served by the server. `VITE_API_BASE=""` (same origin).
- **Host:** **Fly.io** (recommended — cheap/free tier, persistent volumes, HTTPS). Render /
  Railway are equivalent; Cloud Run/ECS if you already live in AWS/GCP.

## Config / secrets (set at deploy)

| Var | Value | Note |
|---|---|---|
| `PUBLIC_BASE_URL` | the deployed HTTPS URL | **critical** — link URLs embed it |
| `FIELD_ENCRYPTION_KEY` | real 64-hex key | **must not be the dev default** in a deploy |
| `RAIL_WEBHOOK_SECRET` | random secret | signed settlement webhook |
| `LIVE_RAIL_ENABLED` | `false` | stays off (guard) — mock/sandbox only |
| `PAYER_AUTH_ENABLED` | off (or on to demo OTP) | feature flag |
| `MODEL_API_KEY` | optional | enables the LLM fallback |

The empty-vs-unset guard already fails safe.

## Persistence
- **SQLite on a persistent volume** (Fly volume) — simplest; survives restarts. *(Recommended for the demo.)*
- **Neon Postgres** — the store port makes this a `PostgresStore` adapter (a **data change**, not a rewrite); the harden step for durable / multi-instance.
- **Ephemeral** — accept a reset on each redeploy (fine for a throwaway demo).

## Public-demo safety
Even mock, a public `create` is an abuse surface. Per-IP rate limit + amount caps already
exist. For a public link consider a **light gate** (a demo merchant key via
`MERCHANT_AUTH_ENABLED`, or platform basic-auth) to stop spam. Keep the **non-deployable /
mock-rail banner** visible so nobody mistakes it for production.

## Artifacts to produce (the build step)
1. Fastify **static-serve** for `web/dist` + the leak-proof `/i/*` shell + SPA fallback.
2. Multi-stage **Dockerfile** (build web + server; Node 24 runtime).
3. **`fly.toml`** (or `render.yaml`) — port, health check `/healthz`, volume, env.
4. **GitHub Actions deploy** on `main` (version-bump-to-release pattern) → build image → deploy.
5. **`DEPLOY.md` runbook:** the exact commands you run (account, `fly secrets set …`,
   `fly deploy`), rollback (redeploy previous image; live-rail stays off), and a smoke check.
6. An **M6 — Deployment** backlog to track it, built via the same issue → branch → PR flow.

## Who does what
- **Me:** all artifacts above (code + config + CI + runbook), verified locally (`docker build`, `/healthz`).
- **You:** create the Fly/Render account, set the secrets, run `fly deploy` (or approve the
  CI deploy), and point a custom domain if wanted.

## Ops / rollback
Health `/healthz` + `/readyz` (host checks) · metrics `/metrics` · structured redacted logs.
Rollback = redeploy the previous image tag; the live-rail flag stays off by construction;
snapshot the SQLite volume if used.
