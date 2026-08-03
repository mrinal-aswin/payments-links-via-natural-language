# UI — Architecture

## Stack
- **Vite + React + TypeScript + Tailwind** (design tokens as CSS variables; Tailwind
  theme extends the tokens). Lightweight client-side router.
- **Typed API client** — a thin `fetch` wrapper over the existing endpoints
  (`src/server/app.ts`), sharing the domain types from `src/domain/types.ts` where
  possible (single source of truth for shapes).
- **Tests:** Vitest + Testing Library for components; Playwright for the two e2e flows.
  Reuses the repo's zero-token/no-network discipline (mock the API).

## Where it lives
`web/` workspace in the repo (kept out of the server's build). The Fastify server gains
a static-serve for the built assets and the `/i/:token` payer entry (which returns the
**generic leak-proof shell** with the required headers; the SPA hydrates from there).

## Component structure
```
web/src/
  theme/            tokens.css (CSS vars, light+dark), tailwind.config
  lib/api.ts        typed client: createIntent, resolve, details, collect, status,
                    cancel, revoke, authStart/Verify, parse
  components/       Button, Card, Input, AmountDisplay, StatusBadge, FlagChip,
                    CopyField, QRCode, ShareButton, ThemeToggle, Stepper, Toast, ...
  routes/
    author/        New, Review, Created, Dashboard
    payer/         Landing (generic), Review, Otp, Result, NotFound
  App.tsx, main.tsx
```

## Staying leak-proof (the load-bearing constraint)
- The `/i/:token` document is a **generic shell**: server sets `X-Robots-Tag: noindex`,
  `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, **no OG/Twitter meta**, and
  the HTML contains **no amount/payee/purpose**. The SPA reveals details only after the
  user taps "Review details", via `POST .../details` — so GET-only preview/AV bots (which
  don't execute JS or POST) learn nothing. This mirrors the CLI/API behaviour exactly.
- The **URL only ever holds the opaque token.** No payment data in query/hash.
- The `management_token` is rendered once and never written to storage.

## Parser placement
Two options, either fine:
- **(a)** Reuse `src/parser` in the browser (the rules parser is pure, deterministic,
  zero-dep) — parse locally, confirm, then `POST /v1/payment-intents`. Fastest UX.
- **(b)** Add a tiny `POST /parse` server route returning the `ParseResult` — keeps one
  parser build. Recommended if the LLM fallback (M2) is ever enabled (keeps the key server-side).

## Delivery
M4 is a set of feature branches under the existing flow (issue → branch → PR → merge).
CI gains a `web` job (typecheck + component tests + Playwright). The UI ships against the
mock rail like everything else — **non-deployable practice build**.
