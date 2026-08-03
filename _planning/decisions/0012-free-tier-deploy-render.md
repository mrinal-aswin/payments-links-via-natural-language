# ADR-0012: Free-tier deploy target is Render (ephemeral SQLite for the mock demo)

- **Status:** Accepted (adjusts the M6 deploy target; builds on the M6 deployment blueprint)
- **Date:** 2026-08-03
- **Deciders:** user, Claude

## Context

M6 shipped a single-origin container with a Fly.io config ([fly.toml](../../fly.toml)). Fly.io has
since moved to **pay-as-you-go with no free allowance**, and the user requires a **genuinely free**
host. The app runs SQLite; free tiers give **ephemeral** disks (persistent volumes are paid).

## Decision

Target **Render's free web service** as the default deploy, via a [`render.yaml`](../../render.yaml)
Blueprint that builds the existing `Dockerfile`.

- **No credit card**, Docker build from GitHub, managed HTTPS, auto-deploy on push.
- **SQLite runs in-memory** (`DB_PATH=:memory:`). For a labeled mock demo this is acceptable:
  links are single-use with a 24h TTL, and the in-memory store is already the server's default and
  is exercised by the whole test suite. No persistence code changes.
- **Zero URL wiring:** `PUBLIC_BASE_URL` falls back to Render's injected `RENDER_EXTERNAL_URL`
  (`src/config.ts`), so link URLs embed the correct `*.onrender.com` host without predicting the
  subdomain; the prod guard accepts it too.
- **One required secret** at Blueprint creation: `FIELD_ENCRYPTION_KEY` (`openssl rand -hex 32`);
  `MODEL_API_KEY` (Gemini, ADR-0011) is optional.
- **Fly.io is retained as a documented PAID alternative**; its deploy Action is made
  `workflow_dispatch`-only so it never auto-fails without a token.

## Rationale

The `Dockerfile` is host-agnostic, so the change is a small config + a URL-resolution fallback, not
a rewrite. Render (and Koyeb) were verified to still offer a real no-card free tier in 2026; Railway
is only a trial credit, and Cloud Run/Oracle need a card. Ephemeral data is the right trade for a
throwaway mock demo — durability is out of scope here.

## Consequences

- **Tradeoffs (acceptable for a demo):** the free service **sleeps after ~15 min idle** (30-60s
  cold start), and in-memory data resets on restart/redeploy — a link created before a sleep returns
  the uniform 404 afterward. Documented in [DEPLOY.md](../../DEPLOY.md).
- **Still non-deployable for real:** the live rail stays OFF by construction (ADR-0001/0009);
  `NODE_ENV=production` keeps the encryption-key + base-URL guards active.
- **Portable:** Koyeb or any Docker host works from the same image + env; only `render.yaml` is
  Render-specific.
