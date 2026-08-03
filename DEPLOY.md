# DEPLOY.md — deploying the mock-rail demo

> **This is a non-deployable practice build → a LABELED mock-rail demo.** No real money moves;
> the live rail stays **off** by construction (guard). A genuine payments launch would additionally
> need a real PSP adapter, payer auth on, PCI-DSS scope, and legal sign-off — out of scope. See
> [ADR-0012](_planning/decisions/0012-free-tier-deploy-render.md) and
> `_planning/blueprint/deployment.md`.

The app is a **single container**: one Fastify process serves the API + the built SPA + the
leak-proof `/i/*` page on one origin. It runs SQLite **in-memory**, so it needs no disk — demo
data is throwaway (links are single-use, 24h TTL) and resets on restart.

---

## Free deploy — Render (recommended, no credit card)

Render's free web service builds the `Dockerfile` straight from GitHub and gives a public HTTPS
URL. Tradeoffs (fine for a demo): it **sleeps after ~15 min idle** (30-60s cold start) and the
disk is **ephemeral**.

### Steps (the account + the click are yours — I can't log into your Render account)
1. Push is already done — [`render.yaml`](render.yaml) is in the repo root.
2. Render dashboard → **New** → **Blueprint** → connect this GitHub repo. Render reads
   `render.yaml`.
3. When prompted for the `sync: false` env vars, set:
   - **`FIELD_ENCRYPTION_KEY`** (required) — generate locally and paste:
     ```bash
     openssl rand -hex 32
     ```
   - **`MODEL_API_KEY`** (optional) — your Gemini key to enable the LLM fallback; leave blank to
     stay rules-only.
4. **Apply** → Render builds the image and deploys.

No URL wiring needed: `PUBLIC_BASE_URL` auto-derives from Render's `RENDER_EXTERNAL_URL`, so the
generated link URLs embed the correct `*.onrender.com` host. (Set `PUBLIC_BASE_URL` explicitly only
for a custom domain.) Every later push to `main` auto-redeploys.

### Smoke check
```bash
curl -s https://<your-service>.onrender.com/healthz     # {"status":"ok"}  (first hit may cold-start ~30-60s)
open  https://<your-service>.onrender.com/               # author UI
open  https://<your-service>.onrender.com/i/anything     # leak-proof payer shell (no data)
```
Then in the UI: parse *“Collect AED 500 from ranjith, whose Id is ranjit@upi for design works”* →
Create → open the link → **Review details** → **Confirm & pay** (mock rail → `pending`; never
claims “paid”). Note: if the service slept between creating and opening a link, the in-memory link
is gone → uniform 404 (expected on the free tier).

### Other free hosts
The `Dockerfile` is host-agnostic — **Koyeb** (also free, no card) works by pointing a Docker
service at the repo; set the same env vars. Only `render.yaml` is Render-specific.

---

## Paid alternative — Fly.io (optional)

Fly.io is now pay-as-you-go (no free allowance). The config is retained for a paid deploy.

```bash
brew install flyctl && fly auth login
fly launch --no-deploy --copy-config          # uses fly.toml; choose an app name + region
fly volumes create collect_data --size 1 -r <region>   # SQLite persistence at /data
fly secrets set \
  PUBLIC_BASE_URL="https://<your-app>.fly.dev" \
  FIELD_ENCRYPTION_KEY="$(openssl rand -hex 32)" \
  RAIL_WEBHOOK_SECRET="$(openssl rand -hex 24)"
fly deploy
```
CI path: add a `FLY_API_TOKEN` repo secret, then run the **Deploy (Fly.io)** workflow manually from
the Actions tab (`.github/workflows/deploy.yml` is `workflow_dispatch`-only so it never auto-fails).

---

## Config notes
- **Live rail is off by construction** — no real money is ever at risk. `NODE_ENV=production`
  (set in the `Dockerfile`) makes the app **refuse the dev encryption key** and require a base URL
  (satisfied by `RENDER_EXTERNAL_URL` on Render).
- **LLM fallback (ADR-0011):** set `MODEL_API_KEY` **or** `GEMINI_API_KEY` = your Gemini key to
  enable (defaults: `MODEL_PROVIDER=gemini`, `MODEL_ID=gemini-flash-latest` — an auto-current alias
  that won't 404 when a pinned model retires). Off by default; the NL intent text is sent to Google
  only when enabled. Nothing sensitive ever enters a shareable URL (server-side call). Diagnose via
  `GET /metrics` → `model.enabled` + `model.lastError` (the exact provider error). The key must be a
  **Google AI Studio** key (aistudio.google.com), not a Vertex AI credential.
- Demo payer OTP: `PAYER_AUTH_ENABLED=true`. Gate spam: `MERCHANT_AUTH_ENABLED=true`.
- **Persistence:** in-memory by default. For durable storage later, add a store adapter (the store
  port makes it a data change, not a rewrite) or a paid host with a volume.
