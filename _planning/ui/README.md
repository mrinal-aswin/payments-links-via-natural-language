# UI Blueprint — Web Client (M4)

A web UI for the NL → payment-collect-link utility, themed in a **Nomod-inspired**
blue-gradient fintech style (our own product; not Nomod's branding/assets). It is a
**client of the existing HTTP API** (`src/server/app.ts`) — it adds no new backend
authority and must **not** weaken the security model.

## Read order

- [design-system.md](design-system.md) — the Nomod-inspired theme (tokens, components).
- [screens.md](screens.md) — author + payer flows, screen by screen.
- [architecture.md](architecture.md) — stack, structure, and how the UI stays leak-proof.

## Alignment with the existing planning (non-negotiable)

The UI is a thin presentation layer; every rule from the spec/ADRs still holds:

1. **Leak-proof payer page (spec/05, spec/04).** The payer landing (`/i/:token`) renders
   a **generic shell** with `noindex`, `no-referrer`, `no-store`, no OpenGraph/Twitter
   tags, and **no amount/payee/purpose** in the initial HTML or the URL. Sensitive fields
   load **client-side only after an explicit gesture** via `POST .../details` — so
   preview/AV bots (GET-only, no JS) learn nothing.
2. **The URL carries only the opaque token.** No payment data in query strings ever.
3. **The confirm gate is the UI.** The author's "Create link" button IS the `--confirm`
   step; force-confirm flags (defaulted currency, large/ambiguous amount, unverified
   alias) are surfaced prominently and block a one-click create (ADR-0006).
4. **No parse auto-creates.** Parsing shows a review; creation is a separate explicit act.
5. **Money is display-only formatting** of integer minor units from the API — the UI
   never does money math.
6. **Feature-flagged M2/M3 capabilities** (payer OTP auth, etc.) render only when the API
   exposes them; default flows match the M1 non-deployable build.
7. **No secrets in the client.** The one-time `management_token` is shown once to the
   author with a copy + warning; it is never persisted by the UI.

## Key decisions (confirmable)

- **Stack:** Vite + React + TypeScript + Tailwind (design tokens as CSS variables).
- **Scope:** author flow + payer flow + a small design system, delivered as **M4**.
- **Theme (M5, current):** Stripe-inspired "Stripi" — deep-navy ink, electric-indigo CTA,
  gradient-mesh hero, Inter-300 + `tnum` money, pill buttons, dark dashboard shell. Canonical
  spec: root [DESIGN.md](../../DESIGN.md) · [ADR-0010](decisions/0010-adopt-stripi-design-language.md).
  Supersedes the M4 Nomod-inspired theme. Our own product; not Stripe's/Stripi's branding.
