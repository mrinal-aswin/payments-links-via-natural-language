# DEPLOY.md — deploying the mock-rail demo

> **This is a non-deployable practice build → a LABELED mock-rail demo.** No real money
> moves; the live rail stays **off** by construction (guard). A genuine payments launch
> would additionally need a real PSP adapter, payer auth on, PCI-DSS scope, and legal
> sign-off — out of scope. See `_planning/blueprint/deployment.md`.

The app is a **single container**: one Fastify process serves the API + the built SPA +
the leak-proof `/i/*` page on one origin.

## Prerequisites (you do these — I can't create accounts or enter payment details)
- A **Fly.io** account, `flyctl` installed (`brew install flyctl`), `fly auth login`.
- Optional: a custom domain.

## One-time setup
```bash
fly launch --no-deploy --copy-config          # uses fly.toml; choose an app name + region
fly volumes create collect_data --size 1 -r <region>   # SQLite persistence at /data

# secrets (NEVER in fly.toml):
fly secrets set \
  PUBLIC_BASE_URL="https://<your-app>.fly.dev" \
  FIELD_ENCRYPTION_KEY="$(openssl rand -hex 32)" \
  RAIL_WEBHOOK_SECRET="$(openssl rand -hex 24)"
```

## Deploy
```bash
fly deploy                # builds the image (web + server) and releases
```
Or push to `main` / run the **Deploy** GitHub Action (needs a `FLY_API_TOKEN` repo secret);
it runs only after the **CI** gate passes.

## Smoke check
```bash
curl -s https://<app>.fly.dev/healthz         # {"status":"ok"}
open  https://<app>.fly.dev/                   # author UI
open  https://<app>.fly.dev/i/anything         # leak-proof payer shell (no data)
```
Then in the UI: parse *“Collect AED 500 from ranjith, whose Id is ranjit@upi for design
works”* → Create → open the link → **Review details** → **Confirm & pay** (mock rail →
`pending`; never claims “paid”).

## Rollback
```bash
fly releases                       # list
fly releases rollback              # previous release
fly volumes snapshots create <id>  # snapshot the SQLite volume before risky changes
```
No real money is ever at risk — the live rail stays off by construction.

## Config notes
- `PUBLIC_BASE_URL` **must** match the deployed URL — link URLs embed it.
- `NODE_ENV=production` makes the app **refuse the dev encryption key** and require `PUBLIC_BASE_URL`.
- Demo payer OTP: `fly secrets set PAYER_AUTH_ENABLED=true`. Gate spam: `MERCHANT_AUTH_ENABLED=true`.
- **LLM fallback (ADR-0011):** `fly secrets set MODEL_API_KEY=<gemini-key>`. Provider defaults to
  Gemini (`MODEL_PROVIDER=gemini`, `MODEL_ID=gemini-2.5-flash` — both overridable). Off by
  default; empty/unset ⇒ rules-only. The rules parser always wins on amount/currency/alias and the
  LLM path force-confirms, so the model can never move money. **Privacy:** when enabled, the NL
  instruction text (which may include amount/alias/name/purpose) is sent to Google — the boot log
  says so loudly. Nothing sensitive ever enters a shareable URL (server-side call only).
- Harden persistence to Postgres later by adding a store adapter (the store port makes it a data change, not a rewrite).

## Other hosts
The `Dockerfile` is host-agnostic — Render/Railway/Cloud Run work by pointing at it; only
`fly.toml` is Fly-specific (swap for `render.yaml` etc.).
